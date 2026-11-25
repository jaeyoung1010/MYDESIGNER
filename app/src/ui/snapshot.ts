/** Preserve a self-contained snapshot when the displayed image is the bundled example. */
export async function snapshotImage(current: string, sample: string, loadSample: () => Promise<string>): Promise<string> {
  return current === sample ? loadSample() : current;
}
