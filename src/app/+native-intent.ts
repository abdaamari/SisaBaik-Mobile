export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // The browser session consumes this callback; don't also route its tokens to a screen.
  if (path.split(/[?#]/, 1)[0] === 'sisabaikmobile://auth/callback') {
    return initial ? '/login' : null;
  }
  return path;
}
