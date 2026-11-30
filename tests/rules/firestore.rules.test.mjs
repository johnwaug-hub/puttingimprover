// Firestore security-rules tests.
//
// Run (PowerShell), from C:\PI:
//   npm install --no-save @firebase/rules-unit-testing firebase@11 --legacy-peer-deps
//   npx firebase emulators:exec --only firestore --project demo-rt "node tests/rules/firestore.rules.test.mjs"
//
// Needs the Firestore emulator (Java). Exits non-zero if any check fails.
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, addDoc, collection } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const [h, p] = host.split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-rt',
  firestore: { host: h, port: Number(p), rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') }
});

let failed = 0;
async function check(name, promise) {
  try { await promise; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' -> ' + String(e.message).split('\n')[0]); }
}
const db = (uid) => env.authenticatedContext(uid).firestore();
const A = 'userA', B = 'userB', C = 'userC';

await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const d = ctx.firestore();
  await setDoc(doc(d, 'users/userB'), { totalPoints: 10, achievements: [] });
  await setDoc(doc(d, 'users/userA'), { totalPoints: 5, achievements: [] });
  await setDoc(doc(d, 'activity_feed/post1'), { userId: B, text: 'hi', reactions: {}, comments: [] });
  await setDoc(doc(d, 'live_sessions/live1'), { hostId: A, playerIds: [A, B], status: 'active' });
  await setDoc(doc(d, 'users/userB/notifications/n1'), { text: 'x' });
  await setDoc(doc(d, 'users/userB/friends/userA'), { status: 'accepted' });
  await setDoc(doc(d, 'users/userA/friends/userB'), { status: 'accepted' });
});

console.log('Friendship forgery');
await check('stranger cannot forge friendship', assertFails(setDoc(doc(db(C), 'friendships/userC_userB'), { id: 'x', user1: C, user2: B })));
await check('stranger cannot write victim sessions', assertFails(setDoc(doc(db(C), 'users/userB/sessions/s1'), { makes: 1 })));
await check('stranger cannot edit victim points', assertFails(updateDoc(doc(db(C), 'users/userB'), { totalPoints: 999999 })));

console.log('Friend request flow');
await check('create request as someone else denied', assertFails(setDoc(doc(db(C), 'friend_requests/userA_userB'), { fromUserId: A, toUserId: B, status: 'pending' })));
await check('create request already accepted denied', assertFails(setDoc(doc(db(A), 'friend_requests/userA_userB'), { fromUserId: A, toUserId: B, status: 'accepted' })));
await check('A sends pending request', assertSucceeds(setDoc(doc(db(A), 'friend_requests/userA_userB'), { id: 'userA_userB', fromUserId: A, toUserId: B, status: 'pending' })));
await check('A cannot forge friendship while pending', assertFails(setDoc(doc(db(A), 'friendships/userA_userB'), { id: 'userA_userB', user1: A, user2: B })));
await check('A cannot accept own request', assertFails(updateDoc(doc(db(A), 'friend_requests/userA_userB'), { status: 'accepted' })));
await check('stranger cannot read request', assertFails(getDoc(doc(db(C), 'friend_requests/userA_userB'))));
await check('recipient can read request', assertSucceeds(getDoc(doc(db(B), 'friend_requests/userA_userB'))));
await check('B accepts', assertSucceeds(updateDoc(doc(db(B), 'friend_requests/userA_userB'), { status: 'accepted', acceptedAt: 'now' })));
await check('B creates friendship doc 1', assertSucceeds(setDoc(doc(db(B), 'friendships/userB_userA'), { id: 'userB_userA', user1: B, user2: A })));
await check('B creates friendship doc 2', assertSucceeds(setDoc(doc(db(B), 'friendships/userA_userB'), { id: 'userA_userB', user1: A, user2: B })));
await check('friendship members cannot be changed', assertFails(updateDoc(doc(db(A), 'friendships/userA_userB'), { user2: C })));
await check('accepting again (re-writing the same friendship) works', assertSucceeds(setDoc(doc(db(B), 'friendships/userB_userA'), { id: 'userB_userA', user1: B, user2: A, createdAt: 'again' })));
await check('stranger cannot create friendship using others accepted request', assertFails(setDoc(doc(db(C), 'friendships/userC_userA'), { id: 'x', user1: C, user2: A })));

console.log('Friend access after accepting');
await check('friend A can log a session for B', assertSucceeds(setDoc(doc(db(A), 'users/userB/sessions/s2'), { makes: 5 })));
await check('friend A can update B stat fields', assertSucceeds(updateDoc(doc(db(A), 'users/userB'), { totalPoints: 20 })));
await check('friend A cannot change B profile fields', assertFails(updateDoc(doc(db(A), 'users/userB'), { displayName: 'hacked' })));
await check('stranger still denied', assertFails(setDoc(doc(db(C), 'users/userB/sessions/s3'), { makes: 5 })));

console.log('Notifications');
await check('anyone can send a notification', assertSucceeds(setDoc(doc(db(C), 'users/userB/notifications/n2'), { text: 'hello' })));
await check('stranger cannot delete notification', assertFails(deleteDoc(doc(db(C), 'users/userB/notifications/n1'))));
await check('stranger cannot read notifications', assertFails(getDoc(doc(db(C), 'users/userB/notifications/n1'))));
await check('owner can delete notification', assertSucceeds(deleteDoc(doc(db(B), 'users/userB/notifications/n1'))));

console.log('Live sessions');
await check('host can create session', assertSucceeds(setDoc(doc(db(A), 'live_sessions/live2'), { hostId: A, playerIds: [A], status: 'active' })));
await check('cannot create session as another host', assertFails(setDoc(doc(db(C), 'live_sessions/live3'), { hostId: A, playerIds: [A], status: 'active' })));
await check('listed player can update', assertSucceeds(updateDoc(doc(db(B), 'live_sessions/live1'), { lastUpdated: 1 })));
await check('stranger cannot update', assertFails(updateDoc(doc(db(C), 'live_sessions/live1'), { status: 'completed' })));
await check('player cannot delete', assertFails(deleteDoc(doc(db(B), 'live_sessions/live1'))));
await check('host can delete', assertSucceeds(deleteDoc(doc(db(A), 'live_sessions/live1'))));

console.log('Activity feed');
await check('anyone can react', assertSucceeds(updateDoc(doc(db(C), 'activity_feed/post1'), { reactions: { fire: [{ userId: C }] } })));
await check('others cannot edit post text', assertFails(updateDoc(doc(db(C), 'activity_feed/post1'), { text: 'spam' })));
await check('others cannot delete post', assertFails(deleteDoc(doc(db(C), 'activity_feed/post1'))));
await check('cannot post as someone else', assertFails(addDoc(collection(db(C), 'activity_feed'), { userId: B, text: 'fake' })));

console.log('Challenges');
await check('create h2h as someone else denied', assertFails(addDoc(collection(db(C), 'h2h_challenges'), { fromUserId: A, toUserId: B })));
await check('create h2h as self ok', assertSucceeds(setDoc(doc(db(A), 'h2h_challenges/h1'), { fromUserId: A, toUserId: B, status: 'pending' })));
await check('opponent can update h2h', assertSucceeds(updateDoc(doc(db(B), 'h2h_challenges/h1'), { status: 'active' })));
await check('stranger cannot update h2h', assertFails(updateDoc(doc(db(C), 'h2h_challenges/h1'), { status: 'declined' })));

console.log('Error logs and devices');
await check('signed-in user can log an error', assertSucceeds(addDoc(collection(db(C), 'error_logs'), { uid: C, message: 'boom', kind: 'error' })));
await check('cannot log as someone else', assertFails(addDoc(collection(db(C), 'error_logs'), { uid: A, message: 'boom' })));
await check('cannot read error logs', assertFails(getDoc(doc(db(C), 'error_logs/any'))));
await check('owner can store device token', assertSucceeds(setDoc(doc(db(C), 'users/userC/devices/tok1'), { token: 'tok1' })));
await check('others cannot read device token', assertFails(getDoc(doc(db(A), 'users/userC/devices/tok1'))));

console.log('Unfriending');
await check('stranger cannot edit anyone elses friends list', assertFails(deleteDoc(doc(db(C), 'users/userB/friends/userA'))));
await check('A removes B from own list', assertSucceeds(deleteDoc(doc(db(A), 'users/userA/friends/userB'))));
await check('A removes self from the other side list', assertSucceeds(deleteDoc(doc(db(A), 'users/userB/friends/userA'))));
await check('stranger cannot delete a friendship', assertFails(deleteDoc(doc(db(C), 'friendships/userA_userB'))));
await check('member deletes both friendship docs', assertSucceeds(Promise.all([deleteDoc(doc(db(A), 'friendships/userA_userB')), deleteDoc(doc(db(A), 'friendships/userB_userA'))])));
await check('member deletes the friend request', assertSucceeds(deleteDoc(doc(db(A), 'friend_requests/userA_userB'))));
await check('friend access is gone after unfriending', assertFails(setDoc(doc(db(A), 'users/userB/sessions/s9'), { makes: 5 })));
await check('can send a fresh request after unfriending', assertSucceeds(setDoc(doc(db(A), 'friend_requests/userA_userB'), { id: 'userA_userB', fromUserId: A, toUserId: B, status: 'pending' })));

console.log('Unauthenticated');
const anon = env.unauthenticatedContext().firestore();
await check('anon cannot read users', assertFails(getDoc(doc(anon, 'users/userB'))));

await env.cleanup();
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll rules checks passed');
process.exit(failed ? 1 : 0);
