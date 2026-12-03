function address(value, external) {
  const u = new URL(value);
  const own = u.hostname === 'freeresourceatlas.com' || u.hostname.endsWith('.freeresourceatlas.com');
  if (u.protocol !== 'https:' || u.username || u.password || u.port || own === external)
    throw new Error('Invalid source or destination URL');
  u.hash = '';
  return u.href;
}
function label(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Missing or oversized text');
  return value.trim();
}

// Each event is a single parameterized D1 statement. Only the run that
// changes a reservation from unsubmitted to reserved may submit a listing.
export function backlinkEvent(event) {
  const source = address(event.source, true);
  const update = (set, condition, params) => ({
    sql: 'UPDATE backlinks SET ' + set + ' WHERE source = ? ' + condition,
    params: [...params, source]
  });
  switch (event.action) {
    case 'discover':
      return {sql: 'INSERT INTO backlinks(source,name,context,instructions) VALUES(?,?,?,?) ON CONFLICT(source) DO NOTHING',
        params: [source, label(event.name, 120), label(event.context, 400), event.instructions ? address(event.instructions, true) : null]};
    case 'reserve':
      return update("submission = 'reserved'", "AND instructions IS NOT NULL AND submission = 'unsubmitted' AND link_state <> 'live'", []);
    case 'release':
      return update("submission = 'unsubmitted'", "AND submission = 'reserved' AND receipt IS NULL", []);
    case 'submit':
      return update("submission = 'submitted', receipt = ?", "AND submission = 'reserved'", [address(event.receipt, true)]);
    case 'decline':
      return update("submission = 'declined'", "AND submission IN ('submitted','reserved')", []);
    case 'verify':
    case 'missing': {
      const checked = new Date(label(event.checkedAt, 32)).toISOString();
      const live = event.action === 'verify';
      const placement = address(event.placement || source, true);
      const params = live ? [placement, address(event.target, false), checked, checked] : [placement, checked];
      const assignments = live ? "link_state='live',placement=?,target=?,verified_at=?,checked_at=?" :
        "link_state='missing',placement=?,checked_at=?";
      return {sql: 'UPDATE backlinks SET ' + assignments + ' WHERE source=? AND (checked_at IS NULL OR checked_at < ?)' +
        (live ? '' : ' AND placement=? AND verified_at IS NOT NULL'), params: [...params, source, checked, ...(live ? [] : [placement])]};
    }
    default: throw new Error('Unknown backlink action');
  }
}
