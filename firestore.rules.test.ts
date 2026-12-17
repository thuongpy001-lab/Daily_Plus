// @ts-nocheck
/**
 * Firestore Security Rules "Dirty Dozen" test specification.
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing installed.
 */
import fs from 'fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const baseProfile = (uid: string) => ({
  ownerId: uid,
  displayName: 'Alice',
  email: 'alice@example.com',
  photoUrl: 'https://example.com/a.jpg',
  brandName: 'Hũ Tài Chính',
  brandEmoji: '',
  brandAvatarMode: 'logo',
  pinHash: '',
  houseRent: 2500000,
  houseRentStorage: 'SHB',
  funds: [],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const baseNote = (uid: string) => ({
  ownerId: uid,
  title: 'Ghi chú',
  type: 'note',
  content: 'Nội dung',
  checklist: [],
  color: 'default',
  pinned: false,
  locked: false,
  clientCreatedAt: '2026-01-01T00:00:00.000Z',
  clientUpdatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: 0,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'qltc-rules-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

test('1. Denies unauthenticated read', async () => {
  const anon = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anon, 'users/alice')));
});

test('2. Denies unverified email write', async () => {
  const unverified = testEnv
    .authenticatedContext('alice', { email: 'alice@example.com', email_verified: false })
    .firestore();
  await assertFails(setDoc(doc(unverified, 'users/alice'), baseProfile('alice')));
});

test('3. Denies cross-user PII read', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  const bob = testEnv.authenticatedContext('bob', { email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertFails(getDoc(doc(bob, 'users/alice')));
});

test('4. Denies cross-user subcollection list', async () => {
  const bob = testEnv.authenticatedContext('bob', { email_verified: true }).firestore();
  await assertFails(getDocs(collection(bob, 'users/alice/notes')));
});

test('5. Enforces ownerId on subcollection list query', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertSucceeds(
    getDocs(query(collection(alice, 'users/alice/notes'), where('ownerId', '==', 'alice')))
  );
  await assertFails(getDocs(collection(alice, 'users/alice/notes')));
});

test('6. Denies listing /users directory', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertFails(getDocs(collection(alice, 'users')));
});

test('7. Denies ownerId spoofing on create', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertFails(setDoc(doc(alice, 'users/alice/notes/n1'), baseNote('bob')));
});

test('8. Denies shadow/ghost fields on create and update', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertFails(setDoc(doc(alice, 'users/alice'), { ...baseProfile('alice'), isAdmin: true }));
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertFails(
    updateDoc(doc(alice, 'users/alice'), { role: 'admin', updatedAt: serverTimestamp() })
  );
});

test('9. Denies tampering immutable fields createdAt/ownerId', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertFails(
    updateDoc(doc(alice, 'users/alice'), {
      createdAt: Timestamp.fromMillis(1000),
      updatedAt: serverTimestamp(),
    })
  );
});

test('10. Denies forged client timestamp on create', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertFails(
    setDoc(doc(alice, 'users/alice'), {
      ...baseProfile('alice'),
      createdAt: Timestamp.fromMillis(1000),
      updatedAt: Timestamp.fromMillis(1000),
    })
  );
});

test('11. Denies base64 photoUrl and oversized content or invalid IDs', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertFails(
    setDoc(doc(alice, 'users/alice'), {
      ...baseProfile('alice'),
      photoUrl: 'data:image/png;base64,iVBORw0KGgo=',
    })
  );
  await assertSucceeds(setDoc(doc(alice, 'users/alice'), baseProfile('alice')));
  await assertFails(
    setDoc(doc(alice, 'users/alice/notes/n1'), {
      ...baseNote('alice'),
      content: 'a'.repeat(10001),
    })
  );
  await assertFails(setDoc(doc(alice, 'users/alice/notes/bad.id!'), baseNote('alice')));
});

test('12. Denies orphaned subcollection write without parent profile', async () => {
  const alice = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
  await assertFails(setDoc(doc(alice, 'users/alice/notes/n1'), baseNote('alice')));
});
