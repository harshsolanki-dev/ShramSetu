export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const details = result.error.issues.map((issue) => {
        if (issue.code === 'unrecognized_keys' && Array.isArray(issue.keys)) {
          return {
            field: issue.keys.join(', '),
            message: `Field(s) not allowed in this request: ${issue.keys.join(', ')}`,
          };
        }
        return {
          field: issue.path.join('.') || 'body',
          message: issue.message,
        };
      });

      return res.status(400).json({
        error: 'Validation failed',
        message: details[0]?.message || 'Invalid request data',
        details,
      });
    }

    req.validatedBody = result.data;
    return next();
  };
}
