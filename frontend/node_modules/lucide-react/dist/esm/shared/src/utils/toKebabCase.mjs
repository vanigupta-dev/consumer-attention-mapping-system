const toKebabCase = (value) => {
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;
  return (value.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
};

export { toKebabCase };
//# sourceMappingURL=toKebabCase.mjs.map
