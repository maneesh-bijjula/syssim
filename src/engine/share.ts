import type { ArchEdge, ArchNode } from './types';

export interface SharedArchitecture {
  v: 1;
  name: string;
  trafficMultiplier: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeArchitectureToHash(payload: SharedArchitecture): string {
  const json = JSON.stringify(payload);
  return `#arch=${toBase64Url(json)}`;
}

export function decodeArchitectureFromHash(hash: string): SharedArchitecture | null {
  try {
    if (!hash || !hash.includes('arch=')) return null;
    const match = hash.match(/arch=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const parsed = JSON.parse(fromBase64Url(match[1])) as Partial<SharedArchitecture>;
    if (
      parsed.v !== 1 ||
      !Array.isArray(parsed.nodes) ||
      !Array.isArray(parsed.edges)
    ) {
      return null;
    }
    return {
      v: 1,
      name: typeof parsed.name === 'string' ? parsed.name : 'Shared Architecture',
      trafficMultiplier:
        typeof parsed.trafficMultiplier === 'number' ? parsed.trafficMultiplier : 1,
      nodes: parsed.nodes,
      edges: parsed.edges,
    };
  } catch {
    return null;
  }
}
