/* FindIt AI — fixed lists: categories, colors, campus buildings, safe hand-off spots.
   Classic script (works from file://) that also exports for Node tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.catalog = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var categories = [
    { id: 'electronics', label: 'אלקטרוניקה', icon: 'devices' },
    { id: 'wallets', label: 'ארנקים ומסמכים', icon: 'account_balance_wallet' },
    { id: 'keys', label: 'מפתחות', icon: 'vpn_key' },
    { id: 'student-card', label: 'כרטיס סטודנט', icon: 'badge' },
    { id: 'clothing', label: 'בגדים', icon: 'apparel' },
    { id: 'bags', label: 'תיקים', icon: 'backpack' },
    { id: 'bottles', label: 'בקבוקים', icon: 'water_bottle' },
    { id: 'other', label: 'אחר', icon: 'category' }
  ];

  /* `family` groups colors that are easy to confuse (matching gives partial credit). */
  var colors = [
    { id: 'black', label: 'שחור', family: 'dark', swatch: '#171717' },
    { id: 'gray', label: 'אפור / כסוף', family: 'dark', swatch: '#94a3b8' },
    { id: 'white', label: 'לבן', family: 'light', swatch: '#ffffff' },
    { id: 'blue', label: 'כחול', family: 'blue', swatch: '#2563eb' },
    { id: 'red', label: 'אדום', family: 'red', swatch: '#ef4444' },
    { id: 'other', label: 'אחר / שילוב', family: 'other', swatch: null }
  ];

  /* The pilot building is real. The others are PLACEHOLDERS: replace with the real
     list of main buildings on the Mount Scopus campus. Keep the ids stable once real data exists; reports store buildingId. */
  var campus = 'קמפוס הר הצופים';
  var buildings = [
    { id: 'pilot', label: 'בניין מדעי החברה', pilot: true },
    { id: 'library', label: 'הספרייה המרכזית' },
    { id: 'humanities', label: 'בניין מדעי הרוח' },
    { id: 'cafeteria', label: 'הקפיטריה הראשית' },
    { id: 'dorms', label: 'מעונות הסטודנטים' },
    { id: 'gate', label: 'שער ראשי / תחנות אוטובוס' },
    { id: 'other', label: 'אחר בקמפוס', other: true }
  ];

  /* PLACEHOLDER: safe, staffed spots for returning items (used from stage 5). */
  var handoffSpots = [
    { id: 'security-library', label: 'עמדת הביטחון בספרייה' },
    { id: 'security-gate', label: 'עמדת הביטחון בשער הראשי' }
  ];

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  return {
    campus: campus,
    categories: categories,
    colors: colors,
    buildings: buildings,
    handoffSpots: handoffSpots,
    category: function (id) { return byId(categories, id); },
    color: function (id) { return byId(colors, id); },
    building: function (id) { return byId(buildings, id); },
    handoffSpot: function (id) { return byId(handoffSpots, id); },
    pilotBuilding: function () { return buildings.filter(function (b) { return b.pilot; })[0] || null; }
  };
});
