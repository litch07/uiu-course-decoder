/** Returns a function that runs async tasks one after another, so stored data is never read and written by two at once. */
export function serializer() {
  let queue = Promise.resolve();
  return task => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };
}
