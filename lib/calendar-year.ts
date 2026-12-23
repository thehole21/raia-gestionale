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
export function documentPeriodQuery(year: string | null, month: string | null) {
  if (!month) return documentYearQuery(year);
  if (!yearBounds(year) || !/^(?:[1-9]|1[0-2])$/.test(month)) return '';
  const m = Number(month);
  const last = new Date(Date.UTC(Number(year), m, 0)).getUTCDate();
  const prefix = year + '-' + month.padStart(2, '0');
  return "date >= '" + prefix + "-01' and date <= '" + prefix + '-' + last + "'";
}
