export function calendarYear(date?: string | null) {
  return date?.match(/^([1-9]\d{3})-\d{2}-\d{2}(?:$|T)/)?.[1] || '';
}

export function yearBounds(year: string | null) {
  if (!year || !/^[1-9]\d{3}$/.test(year)) return null;
  return {start: year + '-01-01', end: year + '-12-31'};
}

export function documentYearQuery(year: string | null) {
  const bounds = yearBounds(year);
  return bounds ? "date >= '" + bounds.start + "' and date <= '" + bounds.end + "'" : '';
}
