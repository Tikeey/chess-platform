import { Route, Routes, useParams } from "react-router-dom";

import Layout from "./components/Layout.jsx";
import RequireAuth from "./components/RequireAuth.jsx";
import AdminTeacherRequestsPage from "./pages/AdminTeacherRequestsPage.jsx";
import AssignmentFormPage from "./pages/AssignmentFormPage.jsx";
import AssignmentPage from "./pages/AssignmentPage.jsx";
import AssignmentsPage from "./pages/AssignmentsPage.jsx";
import ClassFormPage from "./pages/ClassFormPage.jsx";
import ClassPage from "./pages/ClassPage.jsx";
import ClassesPage from "./pages/ClassesPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import JoinPage from "./pages/JoinPage.jsx";
import LeaderboardPage from "./pages/LeaderboardPage.jsx";
import LessonFormPage from "./pages/LessonFormPage.jsx";
import LessonPage from "./pages/LessonPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import OnboardingPage from "./pages/OnboardingPage.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import PuzzleCreatePage from "./pages/PuzzleCreatePage.jsx";
import PuzzlePage from "./pages/PuzzlePage.jsx";
import PuzzlesPage from "./pages/PuzzlesPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

// A fresh PuzzlePage per id, so "next puzzle" starts from a clean state.
function KeyedPuzzlePage() {
  const { id } = useParams();
  return <PuzzlePage key={id} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route element={<RequireAuth />}>
          <Route path="profile" element={<ProfilePage />} />
          <Route path="onboarding" element={<OnboardingPage />} />
          <Route path="puzzles" element={<PuzzlesPage />} />
          <Route path="puzzles/:id" element={<KeyedPuzzlePage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="classes/:id" element={<ClassPage />} />
          <Route path="join/:code" element={<JoinPage />} />
          <Route path="lessons/:id" element={<LessonPage />} />
          <Route path="assignments" element={<AssignmentsPage />} />
          <Route path="leaderboard" element={<LeaderboardPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="assignments/:id" element={<AssignmentPage />} />
          {/* The API decides who may edit a class or lesson; these pages show its errors. */}
          <Route path="classes/:id/edit" element={<ClassFormPage />} />
          <Route path="classes/:classId/lessons/new" element={<LessonFormPage />} />
          <Route path="lessons/:id/edit" element={<LessonFormPage />} />
          <Route path="classes/:classId/assignments/new" element={<AssignmentFormPage />} />
          <Route path="assignments/:id/edit" element={<AssignmentFormPage />} />
        </Route>
        <Route element={<RequireAuth roles={["teacher", "admin"]} />}>
          <Route path="puzzles/new" element={<PuzzleCreatePage />} />
          <Route path="classes/new" element={<ClassFormPage />} />
        </Route>
        <Route element={<RequireAuth roles={["admin"]} />}>
          <Route path="admin/teacher-requests" element={<AdminTeacherRequestsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
