// Types of the parts of ZzFX this game uses (the package ships none). Importing the module
// creates its `AudioContext`, so only `output.ts` imports it, and only after a user gesture.
declare module 'zzfx' {
  export const ZZFX: {
    readonly sampleRate: number;
    readonly audioContext: AudioContext;
    buildSamples(...parameters: readonly (number | undefined)[]): Float32Array;
  };
}
