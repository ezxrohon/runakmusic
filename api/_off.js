// Sources the owner switched off (Owner panel > Sources). Cached 20 s; needs Firestore, otherwise nothing is off.
let OFF = { at: 0, set: new Set() };
module.exports = async () => {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return OFF.set;
  if (Date.now() - OFF.at > 20000) { OFF.at = Date.now(); try { const d = await require('./_db').get('settings/sources'); OFF.set = new Set(String((d && d.off) || '').split(',').filter(Boolean)); } catch (e) { /* keep the last known list */ } }
  return OFF.set;
};
