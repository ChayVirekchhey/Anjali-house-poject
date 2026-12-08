export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Anjali House SIMS REST API',
    version: '1.0.0',
    description:
      'Authoritative REST API powering both the Anjali House Admin Web Dashboard and the Flutter Mobile Application.',
  },
  servers: [{ url: '/api', description: 'Primary API Server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': { get: { summary: 'System health check', tags: ['System'] } },
    '/auth/bootstrap-status': { get: { summary: 'Check initial admin setup status', tags: ['Auth'] } },
    '/auth/setup-admin': { post: { summary: 'One-time administrator password claim', tags: ['Auth'] } },
    '/auth/login': { post: { summary: 'Authenticate user and issue JWT', tags: ['Auth'] } },
    '/auth/register': { post: { summary: 'Public student/parent account registration', tags: ['Auth'] } },
    '/auth/forgot-password': { post: { summary: 'Request password reset token', tags: ['Auth'] } },
    '/auth/reset-password': { post: { summary: 'Complete password reset with token', tags: ['Auth'] } },
    '/auth/me': { get: { summary: 'Get authenticated user profile', tags: ['Auth'], security: [{ bearerAuth: [] }] } },
    '/dashboard/overview': { get: { summary: 'Real-time KPI counts & class distribution', tags: ['Dashboard'] } },
    '/students': {
      get: { summary: 'Paginated & filterable student list', tags: ['Students'] },
      post: { summary: 'Create or submit student registration', tags: ['Students'] },
    },
    '/students/{id}': {
      get: { summary: 'Student profile with attendance, grades, transfers', tags: ['Students'] },
      put: { summary: 'Update student record', tags: ['Students'] },
      delete: { summary: 'Soft delete student record', tags: ['Students'] },
    },
    '/students/{id}/approve': { post: { summary: 'Approve or reject pending registration', tags: ['Students'] } },
    '/class-transfers': {
      get: { summary: 'List class transfer audit history', tags: ['Class Transfers'] },
      post: { summary: 'Execute atomic student class transfer', tags: ['Class Transfers'] },
    },
    '/classes': {
      get: { summary: 'List classes with live enrollment counts', tags: ['Classes'] },
      post: { summary: 'Create a new class', tags: ['Classes'] },
    },
    '/teachers': {
      get: { summary: 'List teachers and specialists', tags: ['Teachers'] },
      post: { summary: 'Create teacher profile', tags: ['Teachers'] },
    },
    '/attendance': {
      get: { summary: 'Daily & monthly attendance records', tags: ['Attendance'] },
      post: { summary: 'Record attendance batch with duplicate guard', tags: ['Attendance'] },
    },
    '/grades': {
      get: { summary: 'Student grades & subject averages', tags: ['Grades'] },
      post: { summary: 'Record or update student grade', tags: ['Grades'] },
    },
    '/events': {
      get: { summary: 'Calendar events with category & date filters', tags: ['Calendar & Events'] },
      post: { summary: 'Create calendar event with validation & reminders', tags: ['Calendar & Events'] },
    },
    '/events/{id}': {
      put: { summary: 'Update event & notify participants', tags: ['Calendar & Events'] },
      delete: { summary: 'Cancel or remove event', tags: ['Calendar & Events'] },
    },
    '/event-categories': {
      get: { summary: 'List 10 calendar event categories', tags: ['Calendar & Events'] },
      post: { summary: 'Create custom event category (Admin)', tags: ['Calendar & Events'] },
    },
    '/news': {
      get: { summary: 'List bilingual news articles', tags: ['News'] },
      post: { summary: 'Publish news article (Admin/Staff)', tags: ['News'] },
    },
    '/gallery': {
      get: { summary: 'List gallery photos by category', tags: ['Gallery'] },
      post: { summary: 'Upload photo item (Admin/Staff)', tags: ['Gallery'] },
    },
    '/questions': {
      get: { summary: 'List Q&A threads respecting privacy', tags: ['Q&A'] },
      post: { summary: 'Submit question', tags: ['Q&A'] },
    },
    '/questions/{id}/reply': { post: { summary: 'Admin reply to question', tags: ['Q&A'] } },
    '/contact': {
      get: { summary: 'List contact submissions (Admin)', tags: ['Contact'] },
      post: { summary: 'Submit contact inquiry', tags: ['Contact'] },
    },
    '/notifications': { get: { summary: 'Get notifications & reminders', tags: ['Notifications'] } },
    '/reports/summary': { get: { summary: 'Generate academic, attendance & enrollment reports', tags: ['Reports'] } },
    '/users': { get: { summary: 'User management & RBAC (Admin)', tags: ['Users'] } },
    '/settings': {
      get: { summary: 'Get organization & reminder settings', tags: ['Settings'] },
      put: { summary: 'Update organization settings (Admin)', tags: ['Settings'] },
    },
  },
};

export function renderApiDocsHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Anjali House SIMS — API Documentation</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 960px; margin: 40px auto; padding: 0 20px; color: #202938; background: #F7F9FC; }
    h1 { color: #087A50; margin-bottom: 4px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; margin-bottom: 12px; }
    .method { display: inline-block; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 4px; margin-right: 8px; font-family: monospace; }
    .GET { background: #E8F5EE; color: #075638; }
    .POST { background: #EAF2FF; color: #1765D8; }
    .PUT { background: #FEF3C7; color: #92400E; }
    .DELETE { background: #FEE2E2; color: #991B1B; }
    code { font-family: monospace; font-size: 13px; }
  </style>
</head>
<body>
  <h1>Anjali House SIMS — OpenAPI 3.0 Documentation</h1>
  <p>Authoritative REST API serving the Admin Web Dashboard and Flutter Mobile Application. <a href="/api/openapi.json">Download OpenAPI JSON</a></p>
  <div id="routes"></div>
  <script>
    fetch('/api/openapi.json').then(r => r.json()).then(spec => {
      const container = document.getElementById('routes');
      for (const [path, methods] of Object.entries(spec.paths)) {
        for (const [method, info] of Object.entries(methods)) {
          const div = document.createElement('div');
          div.className = 'card';
          div.innerHTML = '<span class="method ' + method.toUpperCase() + '">' + method.toUpperCase() + '</span><code>/api' + path + '</code> — <strong>' + info.summary + '</strong>';
          container.appendChild(div);
        }
      }
    });
  </script>
</body>
</html>`;
}
