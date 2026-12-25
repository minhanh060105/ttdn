import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ selector: 'app-screens-page', imports: [RouterLink], template: `
  <p class="eyebrow">TTDN</p><h1>Screen index</h1><p class="muted">Browse the reader, writer and administration areas.</p><div class="screen-grid">@for (screen of screens; track screen.path) { <a class="story-card screen-link" [routerLink]="screen.path"><span class="eyebrow">{{ screen.group }}</span><h2>{{ screen.title }}</h2><p class="muted">{{ screen.description }}</p></a> }</div>
` })
export class ScreensPage {
  readonly screens = [
    { path: '/', group: 'Reader', title: 'Home', description: 'Latest stories and recommendations.' },
    { path: '/search', group: 'Reader', title: 'Search', description: 'Search published stories.' },
    { path: '/tag', group: 'Reader', title: 'Trending and tags', description: 'Browse trending stories and tags.' },
    { path: '/publications', group: 'Reader / writer', title: 'Publications', description: 'Browse, create and manage publications.' },
    { path: '/my-posts', group: 'Writer', title: 'My posts', description: 'Review, edit and remove your posts.' },
    { path: '/editor', group: 'Writer', title: 'Post editor', description: 'Create or edit a post.' },
    { path: '/notes', group: 'Writer', title: 'Notes', description: 'Read and publish notes.' },
    { path: '/notifications', group: 'Reader / writer', title: 'Notifications', description: 'Review persisted follows, reactions, comments and report updates.' },
    { path: '/admin/users', group: 'Admin', title: 'Users', description: 'View and moderate accounts.' },
    { path: '/admin/categories', group: 'Admin', title: 'Categories', description: 'Manage categories.' },
    { path: '/admin/languages', group: 'Admin', title: 'Languages', description: 'Manage available languages.' },
    { path: '/admin/reports', group: 'Admin', title: 'Reports', description: 'Review submitted reports.' },
    { path: '/admin/posts', group: 'Admin', title: 'Post review', description: 'Approve or reject submissions.' },
  ];
}
