/**
 * Re-Hardwire Routing Configuration
 */
export interface NavItem {
  label: string;
  href: string;
  icon: string;
  section: string;
  badge?: number;
}

export interface RouteGroup {
  label: string;
  items: NavItem[];
}

export const routes: RouteGroup[] = [
  {
    label: 'Explore & Support',
    items: [
      { label: 'Home', href: '/', icon: 'home', section: 'main' },
      { label: 'Habit builder', href: '/habits', icon: 'loop', section: 'main' },
      { label: 'Guided tools', href: '/tools', icon: 'activity', section: 'main' },
      { label: 'Fidget space', href: '/fidget', icon: 'sparkle', section: 'main' },
      { label: 'Mind games', href: '/games', icon: 'play', section: 'main' },
      { label: 'My support plan', href: '/support-plan', icon: 'shield', section: 'main' },
      { label: 'Boundaries & network', href: '/boundaries', icon: 'shield', section: 'main' },
    ],
  },
  {
    label: 'Coaching & Progress',
    items: [
      { label: 'Chat', href: '/chat', icon: 'chat', section: 'coaching' },
      { label: 'Protocol', href: '/protocol', icon: 'shield', section: 'coaching' },
      { label: 'Success', href: '/success', icon: 'trophy', section: 'coaching' },
      { label: 'Share card', href: '/share', icon: 'send', section: 'coaching' },
    ],
  },
  {
    label: 'Preferences & Advanced',
    items: [
      { label: 'Lab', href: '/lab', icon: 'flask', section: 'tools' },
      { label: 'Dev', href: '/dev', icon: 'code', section: 'tools' },
      { label: 'Account', href: '/account', icon: 'person', section: 'account' },
      { label: 'Settings', href: '/settings', icon: 'settings', section: 'account' },
    ],
  },
];

export const navItems: NavItem[] = routes.flatMap((group) => group.items);

export function getActiveRoute(pathname: string): NavItem | undefined {
  return navItems.find((item) => {
    if (item.href === '/') return pathname === '/';
    return pathname === item.href || pathname.startsWith(item.href + '/');
  });
}

export const pageMeta: Record<string, { title: string; description: string }> = {
  '/': { title: 'Re-Hardwire - Dashboard', description: 'Guided self-help practices and optional coaching' },
  '/habits': { title: 'Re-Hardwire - Habit builder', description: 'Rebuild routines with coach-guided plans, a daily schedule and gentle alerts' },
  '/habits/': { title: 'Re-Hardwire - Habit builder', description: 'Rebuild routines with coach-guided plans, a daily schedule and gentle alerts' },
  '/now': { title: 'Re-Hardwire - Right now', description: 'Choose a small next step for this moment' },
  '/now/': { title: 'Re-Hardwire - Right now', description: 'Choose a small next step for this moment' },
  '/chat': { title: 'Re-Hardwire - Chat', description: 'Check in with the coach service or use on-device tools offline' },
  '/tools': { title: 'Re-Hardwire - Guided tools', description: 'Guided coping practices that work offline' },
  '/tools/': { title: 'Re-Hardwire - Guided tools', description: 'Guided coping practices that work offline' },
  '/fidget': { title: 'Re-Hardwire - Fidget space', description: 'Quiet sensory tools for restless moments, kept on this device' },
  '/fidget/': { title: 'Re-Hardwire - Fidget space', description: 'Quiet sensory tools for restless moments, kept on this device' },
  '/games': { title: 'Re-Hardwire - Mind games', description: 'Short cognitive teasers for memory and focus, scores kept on this device' },
  '/games/': { title: 'Re-Hardwire - Mind games', description: 'Short cognitive teasers for memory and focus, scores kept on this device' },
  '/support-plan': { title: 'Re-Hardwire - My support plan', description: 'A personal support plan saved on this device' },
  '/support-plan/': { title: 'Re-Hardwire - My support plan', description: 'A personal support plan saved on this device' },
  '/boundaries': { title: 'Re-Hardwire - Boundaries & Network', description: 'Set healthy relationship boundaries and track your care plan network' },
  '/boundaries/': { title: 'Re-Hardwire - Boundaries & Network', description: 'Set healthy relationship boundaries and track your care plan network' },
  '/protocol': { title: 'Re-Hardwire - Protocol', description: 'Select and configure your resilience protocol' },
  '/share': { title: 'Re-Hardwire - Share card', description: 'An opt-in growth card with a QR summary, generated on this device' },
  '/share/': { title: 'Re-Hardwire - Share card', description: 'An opt-in growth card with a QR summary, generated on this device' },
  '/success': { title: 'Re-Hardwire - Success', description: 'Your wins and progress tracker' },
  '/account': { title: 'Re-Hardwire - Account', description: 'Manage your account and permissions' },
  '/signin': { title: 'Re-Hardwire - Sign in', description: 'Optional account sign-in for this device session' },
  '/settings': { title: 'Re-Hardwire - Settings', description: 'App preferences and configuration' },
  '/dev': { title: 'Re-Hardwire - Dev', description: 'System status and developer tools' },
  '/lab': { title: 'Re-Hardwire - Lab', description: 'Protocol routing laboratory and experiments' },
};
