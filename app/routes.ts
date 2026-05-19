import { index, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('dashboard', './routes/dashboard.tsx'),
  route('generation/:id', './routes/generation.$id.tsx'),
] satisfies RouteConfig;
