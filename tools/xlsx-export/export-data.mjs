import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const sourcePath = process.argv[2];
const outputDir = path.resolve("public/data");

if (!sourcePath) {
  throw new Error("Usage: node tools/xlsx-export/export-data.mjs <v27-workbook-path>");
}

const input = await FileBlob.load(sourcePath);
const workbook = await SpreadsheetFile.importXlsx(input);

function tableRows(sheetName) {
  const values = workbook.worksheets.getItem(sheetName).getUsedRange().values;
  const headers = values[0].map(String);
  return values.slice(1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

const problems = tableRows("问题空间主表").map((row) => ({
  id: row["问题ID"],
  sourceType: "现网核验修订_v27",
  device: row["对象设备"],
  branch: row["问题分支"],
  classification: row["分支内分类"],
  component: row["技术归属/部件"],
  functionalGoal: row["功能目标"],
  atomicFailureMode: row["原子故障模式"],
  technicalDomain: row["故障技术域"],
  componentType: row["部件类型"],
  failureNature: row["故障性质"],
  businessResult: row["业务结果"],
  problemSpace: row["问题空间归属"],
  symptom: row["典型表征"],
  exclusionRule: row["排他归类规则"],
  repairSuggestion: row["修复建议"],
}));

const layerCapabilities = tableRows("五层结构总览").map((row) => ({
  id: `${row["对象设备"]}:${row["五层"]}`,
  device: row["对象设备"],
  layer: row["五层"],
  structureRetained: row["结构保留"] === "是",
  implementationStatus: row["实现状态"],
  activeInCurrentLink: row["当前链路生效判断"],
  participatingPlanes: String(row["参与面"]).split(/[、，,]/).filter(Boolean),
  responsibility: row["该层具体作用"],
  mainSoftwareOrConfig: row["主要配置/软件"],
  mainHardwareOrCarrier: row["主要硬件/载体"],
  fieldCheckItems: row["现场确认项"],
}));

function countBy(key) {
  return Object.fromEntries([...problems.reduce((map, item) => map.set(item[key], (map.get(item[key]) ?? 0) + 1), new Map())]);
}

const statistics = {
  total: problems.length,
  byDevice: countBy("device"),
  byBranch: countBy("branch"),
  byClassification: countBy("classification"),
  byProblemSpace: countBy("problemSpace"),
  byFailureNature: countBy("failureNature"),
  bySourceType: countBy("sourceType"),
};

const softwareLayers = new Set(["应用层", "传输层", "网络层", "数据链路层", "物理层"]);
const hardwareCategories = new Set(["业务部件", "网络接口", "转发与处理", "资源部件", "供电部件"]);
const ids = new Set(problems.map((item) => item.id));
const classificationValid = problems.every((item) => item.branch === "软件问题空间" ? softwareLayers.has(item.classification) : hardwareCategories.has(item.classification));
const requiredFieldsComplete = problems.every((item) => item.id && item.device && item.branch && item.classification && item.atomicFailureMode);
const validation = {
  uniqueIds: ids.size === problems.length,
  requiredFieldsComplete,
  classificationValid,
  countsValid: problems.length === 139 && statistics.byBranch["软件问题空间"] === 93 && statistics.byBranch["硬件故障树"] === 46,
};

if (!Object.values(validation).every(Boolean)) {
  throw new Error(`Data validation failed: ${JSON.stringify(validation)}`);
}

const metadata = {
  schemaVersion: "1.0.0",
  sourceFile: path.basename(sourcePath),
  generatedAt: new Date().toISOString(),
  recordCount: problems.length,
  validation,
};

await fs.mkdir(outputDir, { recursive: true });
await Promise.all([
  fs.writeFile(path.join(outputDir, "problems.json"), JSON.stringify(problems, null, 2)),
  fs.writeFile(path.join(outputDir, "layer-capabilities.json"), JSON.stringify(layerCapabilities, null, 2)),
  fs.writeFile(path.join(outputDir, "statistics.json"), JSON.stringify(statistics, null, 2)),
  fs.writeFile(path.join(outputDir, "metadata.json"), JSON.stringify(metadata, null, 2)),
]);

console.log(JSON.stringify({ problems: problems.length, layerCapabilities: layerCapabilities.length, validation }, null, 2));
