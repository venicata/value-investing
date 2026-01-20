export const getColorByValue = (value, range1, range2, range3, range4) => {
  if (value === null || value === undefined) return '';
  
  let val = typeof value === 'string' ? parseFloat(value.replace(/[%\s]/g, '')) : value;
  if (isNaN(val)) return '';

  if (val >= range1[0] && val <= range1[1]) {
    return 'bg-green-100 text-green-800 border-green-200';
  } else if (val >= range2[0] && val <= range2[1]) {
    return 'bg-yellow-100 text-yellow-800 border-yellow-200';
  } else if (val >= range3[0] && val <= range3[1]) {
    return 'bg-red-100 text-red-800 border-red-200';
  } else if (range4 && val >= range4[0] && val <= range4[1]) {
    return 'bg-red-100 text-red-800 border-red-200';
  }
  return '';
};
