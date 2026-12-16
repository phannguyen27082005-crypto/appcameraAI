const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
(async () => {
  const uid = process.argv[2];
  if (!uid) throw new Error('Usage: node --env-file=server/.env server/init-camera-owner.js FIREBASE_OWNER_UID');
  const app = initializeApp({credential:applicationDefault(),projectId:process.env.FIREBASE_PROJECT_ID});
  const user = await getAuth(app).getUser(uid);
  if (user.disabled) throw new Error('Owner account is disabled');
  const ref = getFirestore(app).doc('cameraAccess/CAM');
  await getFirestore(app).runTransaction(async tx => {
    if ((await tx.get(ref)).exists) throw new Error('Camera already has an owner; refusing to overwrite');
    tx.create(ref,{ownerUid:uid,roomName:'fallguard-cam01',members:{},createdAt:Date.now()});
  });
  console.log('Camera CAM owner initialized. No other users have access.');
})().catch(error => { console.error(error.code || error.message); process.exitCode=1; });
