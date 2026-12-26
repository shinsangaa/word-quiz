// Firebase와 직접 대화하는 부분만 모아 둔 파일
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, collection, doc, onSnapshot, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let stop = () => {};

export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);
export const onUser = f => onAuthStateChanged(auth, u => { if (!u) stop(); f(u); });

// 단어 하나가 문서 하나: users/{uid}/words/{단어 id}
export function watch(uid, onRows, onError) {
  stop();
  stop = onSnapshot(collection(db, 'users', uid, 'words'), { includeMetadataChanges: true }, snap => {
    if (snap.metadata.fromCache) return; // 서버에서 확인된 내용만 쓴다
    onRows(Object.fromEntries(snap.docs.map(d => [d.id, d.data()])));
  }, onError);
}

export const write = (uid, id, data) => {
  const ref = doc(db, 'users', uid, 'words', id);
  return data ? setDoc(ref, data) : deleteDoc(ref);
};
