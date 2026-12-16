import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { Skeleton } from './components/ui/Primitives';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AiTutorPage = lazy(() =>
  import('./pages/AiTutorPage').then((m) => ({ default: m.AiTutorPage }))
);
const SmartSummaryPage = lazy(() =>
  import('./pages/SmartSummaryPage').then((m) => ({ default: m.SmartSummaryPage }))
);
const QuizGeneratorPage = lazy(() =>
  import('./pages/QuizGeneratorPage').then((m) => ({ default: m.QuizGeneratorPage }))
);
const AdaptiveLearningPage = lazy(() =>
  import('./pages/AdaptiveLearningPage').then((m) => ({ default: m.AdaptiveLearningPage }))
);
const FlashcardsPage = lazy(() =>
  import('./pages/FlashcardsPage').then((m) => ({ default: m.FlashcardsPage }))
);
const LearningPathPage = lazy(() =>
  import('./pages/LearningPathPage').then((m) => ({ default: m.LearningPathPage }))
);
const StudyPlannerPage = lazy(() =>
  import('./pages/StudyPlannerPage').then((m) => ({ default: m.StudyPlannerPage }))
);
const ProgressTrackerPage = lazy(() =>
  import('./pages/ProgressTrackerPage').then((m) => ({ default: m.ProgressTrackerPage }))
);
const DailyChallengePage = lazy(() =>
  import('./pages/DailyChallengePage').then((m) => ({ default: m.DailyChallengePage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

function PageLoader() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-56" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            <Suspense fallback={<PageLoader />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route
          path="/tutor"
          element={
            <Suspense fallback={<PageLoader />}>
              <AiTutorPage />
            </Suspense>
          }
        />
        <Route
          path="/summary"
          element={
            <Suspense fallback={<PageLoader />}>
              <SmartSummaryPage />
            </Suspense>
          }
        />
        <Route
          path="/quiz"
          element={
            <Suspense fallback={<PageLoader />}>
              <QuizGeneratorPage />
            </Suspense>
          }
        />
        <Route
          path="/adaptive"
          element={
            <Suspense fallback={<PageLoader />}>
              <AdaptiveLearningPage />
            </Suspense>
          }
        />
        <Route
          path="/flashcards"
          element={
            <Suspense fallback={<PageLoader />}>
              <FlashcardsPage />
            </Suspense>
          }
        />
        <Route
          path="/learning-path"
          element={
            <Suspense fallback={<PageLoader />}>
              <LearningPathPage />
            </Suspense>
          }
        />
        <Route
          path="/planner"
          element={
            <Suspense fallback={<PageLoader />}>
              <StudyPlannerPage />
            </Suspense>
          }
        />
        <Route
          path="/progress"
          element={
            <Suspense fallback={<PageLoader />}>
              <ProgressTrackerPage />
            </Suspense>
          }
        />
        <Route
          path="/daily-challenge"
          element={
            <Suspense fallback={<PageLoader />}>
              <DailyChallengePage />
            </Suspense>
          }
        />
        <Route
          path="/profile"
          element={
            <Suspense fallback={<PageLoader />}>
              <ProfilePage />
            </Suspense>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
