import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("labs/00-setup", "routes/labs.00-setup.tsx"),
] satisfies RouteConfig;
