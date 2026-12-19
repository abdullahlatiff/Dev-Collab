import Project from '../models/Project.js';
import { Order, Conversation } from '../models/index.js';
import { notFound, forbidden, isObjectId } from './http.js';

export async function getProject(id, { withDeleted = false } = {}) {
  if (!isObjectId(id)) throw notFound('Project');
  const project = await Project.findById(id);
  if (!project || (!withDeleted && project.deletedAt)) throw notFound('Project');
  return project;
}

export function assertOwner(project, user) {
  if (!project.isOwner(user._id) && user.role !== 'admin') throw forbidden('Only the project owner can do that');
}

export function assertMember(project, user) {
  if (!project.isMember(user._id) && !project.isOwner(user._id) && user.role !== 'admin')
    throw forbidden('This workspace is only for project members');
}

export async function hasBoughtCopy(projectId, userId) {
  if (!userId) return false;
  return !!(await Order.exists({ project: projectId, buyer: userId, mode: 'copy', status: 'paid' }));
}

// who may download the project files
export async function canDownload(project, user) {
  if (!user) return false;
  if (user.role === 'admin' || project.isOwner(user._id) || project.isMember(user._id)) return true;
  return hasBoughtCopy(project._id, user._id);
}

// every project gets one group chat for its members, created lazily
export async function ensureProjectChat(project) {
  let convo = await Conversation.findOne({ project: project._id, type: 'project' });
  const memberIds = project.members.map((m) => String(m.user?._id || m.user));
  if (!convo) {
    convo = await Conversation.create({
      type: 'project',
      project: project._id,
      title: project.title,
      createdBy: project.owner,
      members: memberIds.map((u) => ({ user: u })),
    });
    return convo;
  }
  // keep chat members in sync with project members
  const current = convo.members.map((m) => String(m.user));
  const changed =
    current.length !== memberIds.length || memberIds.some((id) => !current.includes(id)) || convo.title !== project.title;
  if (changed) {
    convo.members = memberIds.map((u) => convo.members.find((m) => String(m.user) === u) || { user: u });
    convo.title = project.title;
    await convo.save();
  }
  return convo;
}
