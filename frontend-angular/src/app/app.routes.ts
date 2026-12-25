import { Routes } from '@angular/router';
import { HomePage } from './pages/home.page';
import { SearchPage } from './pages/search.page';
import { LoginPage } from './pages/login.page';
import { RegisterPage } from './pages/register.page';
import { PostDetailPage } from './pages/post-detail.page';
import { OnboardingPage } from './pages/onboarding.page';
import { ProfilePage } from './pages/profile.page';
import { PublicationsPage } from './pages/publications.page';
import { NotesPage } from './pages/notes.page';
import { EditorPage } from './pages/editor.page';
import { AdminPage } from './pages/admin.page';
import { MyPostsPage } from './pages/my-posts.page';
import { TagPage } from './pages/tag.page';
import { ScreensPage } from './pages/screens.page';
import { NotFoundPage } from './pages/not-found.page';
import { NotificationsPage } from './pages/notifications.page';
import { authGuard, adminGuard, writerGuard } from './services/auth.guard';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'search', component: SearchPage },
  { path: 'tag', component: TagPage },
  { path: 'screens', component: ScreensPage },
  { path: 'post/:slug', component: PostDetailPage },
  { path: 'login', component: LoginPage },
  { path: 'register', component: RegisterPage },
  { path: 'onboarding', component: OnboardingPage, canActivate: [authGuard] },
  { path: 'profile/:handle', component: ProfilePage },
  { path: 'editor', component: EditorPage, canActivate: [writerGuard] },
  { path: 'my-posts', component: MyPostsPage, canActivate: [writerGuard] },
  { path: 'publications', component: PublicationsPage },
  { path: 'notes', component: NotesPage, canActivate: [authGuard] },
  { path: 'notifications', component: NotificationsPage, canActivate: [authGuard] },
  { path: 'admin', component: AdminPage, canActivate: [adminGuard] },
  { path: 'admin/:section', component: AdminPage, canActivate: [adminGuard] },
  { path: '**', component: NotFoundPage },
];
