import { badRequest } from '../utils/http.js';

// validate(schema) checks req.body, validate(schema, 'query') checks the query string
export const validate = (schema, where = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[where] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw badRequest(details[0]?.message || 'Invalid input', details);
  }
  if (where === 'body') req.body = result.data;
  else req.valid = result.data; // req.query is read-only in Express 5
  next();
};
