import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { 
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, 
  signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { 
  getFirestore, doc, setDoc, getDoc, collection, addDoc, serverTimestamp, 
  onSnapshot, query, where, getDocs, updateDoc, deleteDoc 
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ✅ Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyCkTIreeSAVekW4NDbSrbM4q9igf_XeUQ0",
  authDomain: "attendance-tracker-e0d5c.firebaseapp.com",
  projectId: "attendance-tracker-e0d5c",
  storageBucket: "attendance-tracker-e0d5c.appspot.com",
  messagingSenderId: "163528676526",
  appId: "1:163528676526:web:741018314f3e868e03893f",
  measurementId: "G-R2KMR5VJVM"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- UI Elements ---
const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");
const logoutBtn = document.getElementById("logoutBtn");
const emailField = document.getElementById("email");
const passwordField = document.getElementById("password");
const errorText = document.getElementById("error");
const authSection = document.getElementById("authSection");
const dashboard = document.getElementById("dashboard");
const clubSelect = document.getElementById("clubSelect");
const membersList = document.getElementById("membersList");
const markAttendanceBtn = document.getElementById("markAttendanceBtn");
const totalStudents = document.getElementById("totalStudents");
const presentToday = document.getElementById("presentToday");
const absentToday = document.getElementById("absentToday");

let currentClub = null;

// --- REGISTER ---
registerBtn.addEventListener("click", async () => {
  const email = emailField.value;
  const password = passwordField.value;
  try {
    const userCred = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", userCred.user.uid), { 
      email, 
      createdAt: serverTimestamp() 
    });
    alert("Registration successful! You can now login.");
  } catch (err) {
    errorText.textContent = err.message;
  }
});

// --- LOGIN ---
loginBtn.addEventListener("click", async () => {
  const email = emailField.value;
  const password = passwordField.value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    errorText.textContent = err.message;
  }
});

// --- LOGOUT ---
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

// --- AUTH STATE ---
onAuthStateChanged(auth, async (user) => {
  if (user) {
    authSection.classList.add("hidden");
    dashboard.classList.remove("hidden");
    await loadClubs(user.uid);
  } else {
    authSection.classList.remove("hidden");
    dashboard.classList.add("hidden");
  }
});

// --- LOAD CLUBS ---
async function loadClubs(userId) {
  const clubsRef = collection(db, "clubs");
  const q = query(clubsRef, where("leaderId", "==", userId));
  const snapshot = await getDocs(q);
  clubSelect.innerHTML = "";
  if (snapshot.empty) {
    membersList.innerHTML = "<p>You have no clubs assigned.</p>";
    return;
  }
  snapshot.docs.forEach(docSnap => {
    const club = { id: docSnap.id, ...docSnap.data() };
    const option = document.createElement("option");
    option.value = club.id;
    option.textContent = club.name;
    clubSelect.appendChild(option);
  });
  currentClub = clubSelect.value;
  loadMembers(currentClub);
  subscribeToAttendance(currentClub);
}

// --- CLUB SELECT CHANGE ---
clubSelect.addEventListener("change", () => {
  currentClub = clubSelect.value;
  loadMembers(currentClub);
  subscribeToAttendance(currentClub);
});

// --- LOAD MEMBERS ---
async function loadMembers(clubId) {
  const docRef = doc(db, "clubs", clubId);
  const docSnap = await getDoc(docRef);
  membersList.innerHTML = "";
  if (docSnap.exists()) {
    docSnap.data().members.forEach(member => {
      const div = document.createElement("div");
      div.innerHTML = `
        <label>
          <input type="checkbox" value="${member.id}" checked /> ${member.name}
        </label>
      `;
      membersList.appendChild(div);
    });
  }
}

// --- CREATE ATTENDANCE (MARK) ---
markAttendanceBtn.addEventListener("click", async () => {
  const checkboxes = document.querySelectorAll("#membersList input[type=checkbox]");
  const records = Array.from(checkboxes).map(cb => ({
    studentId: cb.value,
    status: cb.checked ? "present" : "absent"
  }));

  // Check if attendance already exists for today
  const today = new Date().toISOString().split("T")[0];
  const q = query(collection(db, "attendance"), where("clubId", "==", currentClub), where("date", "==", today));
  const existing = await getDocs(q);

  if (!existing.empty) {
    // Update existing record
    const docId = existing.docs[0].id;
    await updateDoc(doc(db, "attendance", docId), { records, timestamp: serverTimestamp() });
    alert("Attendance updated successfully!");
  } else {
    // Create new record
    await addDoc(collection(db, "attendance"), {
      clubId: currentClub,
      date: today,
      records,
      markedBy: auth.currentUser.uid,
      timestamp: serverTimestamp()
    });
    alert("Attendance marked successfully!");
  }
});

// --- REAL-TIME SUBSCRIBE ---
function subscribeToAttendance(clubId) {
  const q = query(collection(db, "attendance"), where("clubId", "==", clubId));
  onSnapshot(q, (snapshot) => {
    if (!snapshot.empty) {
      // get latest attendance
      const latest = snapshot.docs[snapshot.docs.length - 1].data();
      updateMetrics(latest);
    } else {
      totalStudents.textContent = 0;
      presentToday.textContent = 0;
      absentToday.textContent = 0;
    }
  });
}

// --- UPDATE DASHBOARD METRICS ---
async function updateMetrics(attendanceData) {
  const clubDoc = await getDoc(doc(db, "clubs", currentClub));
  const members = clubDoc.data().members;
  totalStudents.textContent = members.length;
  const presentCount = attendanceData.records.filter(r => r.status === "present").length;
  presentToday.textContent = presentCount;
  absentToday.textContent = members.length - presentCount;
}

// --- DELETE ATTENDANCE (optional) ---
async function deleteAttendance(attendanceId) {
  await deleteDoc(doc(db, "attendance", attendanceId));
  alert("Attendance record deleted successfully!");
}
