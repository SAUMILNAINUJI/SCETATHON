export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
      });
    }
    req.body = parsed.data;
    next();
  };
}
