export async function paginateQuery(Model, req, searchFields = [], filterFields = []) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const sort = req.query.sort || '-createdAt';
  const search = (req.query.search || '').trim();

  const filter = {};
  filterFields.forEach((field) => {
    if (req.query[field] && req.query[field] !== 'All') {
      filter[field] = req.query[field];
    }
  });

  if (search && searchFields.length > 0) {
    filter.$or = searchFields.map((f) => ({ [f]: { $regex: search, $options: 'i' } }));
  }

  const [items, total] = await Promise.all([
    Model.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Model.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}
