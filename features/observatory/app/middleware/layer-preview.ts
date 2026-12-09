export default defineNuxtRouteMiddleware((to) => {
  if (to.query.enter === "1") return navigateTo("/layers?via=middleware", { replace: true });
});
