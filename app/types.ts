export type ProblemBranch = "软件问题空间" | "硬件故障树";
export type ProblemSpace = "离线" | "传输质量" | "其他可用性";

export interface ProblemRecord {
  id: string;
  sourceType: string;
  device: string;
  branch: ProblemBranch;
  classification: string;
  component: string;
  functionalGoal: string;
  atomicFailureMode: string;
  technicalDomain: string;
  componentType: string;
  failureNature: string;
  businessResult: string;
  problemSpace: ProblemSpace;
  symptom: string;
  exclusionRule: string;
  repairSuggestion: string;
}

export interface LayerCapability {
  id: string;
  device: string;
  layer: string;
  structureRetained: boolean;
  implementationStatus: string;
  activeInCurrentLink: string;
  participatingPlanes: string[];
  responsibility: string;
  mainSoftwareOrConfig: string;
  mainHardwareOrCarrier: string;
  fieldCheckItems: string;
}

export interface ProblemStatistics {
  total: number;
  byDevice: Record<string, number>;
  byBranch: Record<string, number>;
  byClassification: Record<string, number>;
  byProblemSpace: Record<string, number>;
  byFailureNature: Record<string, number>;
  bySourceType: Record<string, number>;
}
