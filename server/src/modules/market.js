import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import Project from '../models/Project.js';
import User, { PUBLIC_USER } from '../models/User.js';
import { Order, OwnershipHistory, CollabRequest } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getProject, ensureProjectChat } from '../utils/access.js';
import { badRequest, conflict, forbidden, notFound, isObjectId } from '../utils/http.js';
import { notify, logActivity, audit } from '../utils/events.js';

const router = Router();
router.use(requireAuth);

export const REFUND_DAYS = 7;

// Luhn check so the fake card form still behaves like a real one (try 4242 4242 4242 4242)
function luhn(num) {
  let sum = 0;
  let double = false;
  for (let i = num.length - 1; i >= 0; i -= 1) {
    let d = Number(num[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const checkoutSchema = z.object({
  projectId: z.string(),
  card: z.object({
    name: z.string().trim().min(2, 'Name on card is required').max(60),
    number: z
      .string()
      .transform((s) => s.replace(/\s|-/g, ''))
      .refine((s) => /^\d{13,19}$/.test(s) && luhn(s), 'Card number is not valid'),
    expiry: z
      .string()
      .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Expiry must be MM/YY')
      .refine((s) => {
        const [m, y] = s.split('/').map(Number);
        return new Date(2000 + y, m, 1) > new Date();
      }, 'This card has expired'),
    cvc: z.string().regex(/^\d{3,4}$/, 'CVC must be 3 or 4 digits'),
  }),
});

const orderPopulate = [
  { path: 'buyer', select: PUBLIC_USER },
  { path: 'seller', select: PUBLIC_USER },
  { path: 'project', select: 'title cover owner deletedAt' },
];

router.post('/checkout', validate(checkoutSchema), async (req, res) => {
  const project = await getProject(req.body.projectId);
  const buyer = req.user;
  if (project.isDraft) throw notFound('Project');
  if (project.sale.mode === 'none') throw badRequest('This project is not for sale');
  if (project.isOwner(buyer._id)) throw badRequest("You can't buy your own project");

  const mode = project.sale.mode;
  const amount = project.sale.price;
  const seller = project.owner;
  // only the last 4 digits are kept, the rest of the card is thrown away
  const orderData = {
    buyer: buyer._id,
    seller,
    project: project._id,
    projectTitle: project.title,
    mode,
    amount,
    paymentRef: `SIM-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
    cardLast4: req.body.card.number.slice(-4),
  };

  if (mode === 'copy') {
    if (await Order.exists({ project: project._id, buyer: buyer._id, mode: 'copy', status: 'paid' }))
      throw conflict('You already own a copy of this project');
    const order = await Order.create(orderData);
    await Project.updateOne({ _id: project._id }, { $inc: { salesCount: 1 } });
    notify(seller, { actor: buyer._id, type: 'sale', title: `${buyer.name} bought a copy of "${project.title}"`, body: `+$${amount} (simulated)`, link: '/orders?tab=sales' });
    notify(buyer._id, { type: 'purchase', title: `You bought a copy of "${project.title}"`, body: 'Files are now unlocked on the project page.', link: `/projects/${project._id}` });
    await order.populate(orderPopulate);
    return res.status(201).json({ order });
  }

  // ownership transfer: compare-and-set so two buyers can't both win the same project
  const members = project.members
    .filter((m) => !m.user.equals(seller) && !m.user.equals(buyer._id))
    .map((m) => m.toObject());
  members.unshift({ user: buyer._id, role: 'owner', title: 'Owner', joinedAt: new Date() });
  if (project.sale.keepSeller) members.push({ user: seller, role: 'collaborator', title: 'Previous owner', joinedAt: new Date() });

  const updated = await Project.findOneAndUpdate(
    { _id: project._id, owner: seller, 'sale.mode': 'transfer', deletedAt: null },
    {
      owner: buyer._id,
      members,
      'sale.mode': 'none',
      'sale.keepSeller': false,
      $inc: { salesCount: 1 },
    },
    { returnDocument: 'after' }
  );
  if (!updated) throw conflict('Sorry, this project was just sold to someone else');

  const order = await Order.create(orderData);
  await OwnershipHistory.create({ project: project._id, from: seller, to: buyer._id, order: order._id, reason: 'sale' });
  await CollabRequest.updateMany({ project: project._id, status: 'pending' }, { status: 'cancelled' });
  await ensureProjectChat(updated);
  logActivity(project._id, buyer._id, 'became the new owner after buying the project');

  notify(seller, { actor: buyer._id, type: 'sale', title: `${buyer.name} bought "${project.title}"`, body: `Ownership transferred, +$${amount} (simulated)`, link: '/orders?tab=sales' });
  notify(buyer._id, { type: 'purchase', title: `You now own "${project.title}"`, body: `You can refund within ${REFUND_DAYS} days.`, link: `/workspace/${project._id}` });

  await order.populate(orderPopulate);
  res.status(201).json({ order });
});

router.get('/orders', async (req, res) => {
  const asSeller = req.query.as === 'seller';
  const filter = asSeller ? { seller: req.user._id } : { buyer: req.user._id };
  const items = await Order.find(filter).populate(orderPopulate).sort({ createdAt: -1 }).limit(200);

  const paid = items.filter((o) => o.status === 'paid');
  const summary = {
    count: items.length,
    total: paid.reduce((s, o) => s + o.amount, 0),
    refunded: items.filter((o) => o.status === 'refunded').length,
  };
  const withFlags = items.map((o) => ({
    ...o.toJSON(),
    refundableUntil: new Date(o.createdAt.getTime() + REFUND_DAYS * 864e5),
    canRefund: !asSeller && o.status === 'paid' && Date.now() - o.createdAt.getTime() <= REFUND_DAYS * 864e5,
  }));
  res.json({ items: withFlags, summary, refundDays: REFUND_DAYS });
});

// shared by the buyer route and the admin route
export async function refundOrder(order, { actor, reason = '', byAdmin = false }) {
  if (order.status !== 'paid') throw badRequest('This order was already refunded');
  if (!byAdmin && Date.now() - order.createdAt.getTime() > REFUND_DAYS * 864e5)
    throw badRequest(`Refunds are only possible within ${REFUND_DAYS} days of purchase`);

  if (order.mode === 'transfer') {
    // give the project back, but only if the buyer still owns it
    const project = await Project.findById(order.project);
    if (project && !project.owner.equals(order.buyer))
      throw badRequest('The buyer no longer owns this project, so it cannot be returned');
    if (project) {
      // if the seller deleted their account the buyer simply keeps the project
      const seller = await User.findById(order.seller).select('_id');
      if (seller) {
        const members = project.members
          .filter((m) => !m.user.equals(order.buyer) && !m.user.equals(order.seller))
          .map((m) => m.toObject());
        members.unshift({ user: order.seller, role: 'owner', title: 'Owner', joinedAt: new Date() });
        project.owner = order.seller;
        project.members = members;
        project.sale.mode = 'none';
        await project.save();
        await ensureProjectChat(project);
        await OwnershipHistory.create({ project: project._id, from: order.buyer, to: order.seller, order: order._id, reason: 'refund' });
        logActivity(project._id, actor, 'refunded the purchase, ownership went back to the seller');
      }
    }
  }

  order.status = 'refunded';
  order.refundedAt = new Date();
  order.refundReason = reason;
  await order.save();
  await Project.updateOne({ _id: order.project, salesCount: { $gt: 0 } }, { $inc: { salesCount: -1 } });

  notify(order.seller, { type: 'refund', title: `Order for "${order.projectTitle}" was refunded`, body: `-$${order.amount} (simulated)`, link: '/orders?tab=sales' });
  notify(order.buyer, { type: 'refund', title: `Refund done for "${order.projectTitle}"`, body: `$${order.amount} returned (simulated)`, link: '/orders' });
  if (byAdmin) await audit(actor, 'refund_order', 'order', order._id, reason);
  return order;
}

router.post('/orders/:id/refund', validate(z.object({ reason: z.string().trim().max(300).default('') })), async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Order');
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  if (!order.buyer.equals(req.user._id)) throw forbidden('Only the buyer can ask for a refund');
  await refundOrder(order, { actor: req.user._id, reason: req.body.reason });
  await order.populate(orderPopulate);
  res.json({ order });
});

export default router;
