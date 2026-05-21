import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCnHiypasQ3G7ACyUimDgaanbqMVSGGT4o',
  authDomain: 'ultra-dashboard-e9d05.firebaseapp.com',
  projectId: 'ultra-dashboard-e9d05',
  storageBucket: 'ultra-dashboard-e9d05.firebasestorage.app',
  messagingSenderId: '534446232906',
  appId: '1:534446232906:web:e226ba9dc3cd54c6c59db3',
  measurementId: 'G-18XBNW5C7L'
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);