"use client";

import { useMemo, useState } from "react";
import type { LayerCapability, ProblemRecord, ProblemStatistics } from "./types";

type StructureMode = "software" | "hardware";
type Props = { problems: ProblemRecord[]; capabilities: LayerCapability[]; statistics: ProblemStatistics; onOpenProblems: (device: string, branch: string, classification?: string, component?: string) => void };

const chainDevices = ["摄像机", "光猫", "OLT", "汇聚交换机", "骨干路由", "平台"];
const softwareLayers = ["应用层", "传输层", "网络层", "数据链路层", "物理层"];
const hardwareCategories = ["业务部件", "网络接口", "转发与处理", "资源部件", "供电部件"];

export function StructureExplorer({ problems, capabilities, statistics, onOpenProblems }: Props) {
  const [mode, setMode] = useState<StructureMode>("software");
  const [selectedDevice, setSelectedDevice] = useState("摄像机");
  const [selectedClass, setSelectedClass] = useState("应用层");
  const [selectedComponent, setSelectedComponent] = useState("");
  const branch = mode === "software" ? "软件问题空间" : "硬件故障树";
  const classes = mode === "software" ? softwareLayers : hardwareCategories;

  const deviceProblems = useMemo(() => problems.filter((item) => item.device === selectedDevice && item.branch === branch), [problems, selectedDevice, branch]);
  const classProblems = useMemo(() => deviceProblems.filter((item) => item.classification === selectedClass), [deviceProblems, selectedClass]);
  const components = useMemo(() => [...new Set(classProblems.map((item) => item.component))].sort(), [classProblems]);
  const visibleProblems = selectedComponent ? classProblems.filter((item) => item.component === selectedComponent) : classProblems;

  const count = (device: string, classification?: string) => problems.filter((item) => item.device === device && item.branch === branch && (!classification || item.classification === classification)).length;
  const chooseDevice = (device: string) => {
    setSelectedDevice(device); setSelectedComponent("");
    const next = classes.find((classification) => count(device, classification));
    if (next) setSelectedClass(next);
  };
  const chooseMode = (next: StructureMode) => {
    setMode(next); setSelectedComponent("");
    setSelectedClass(next === "software" ? "应用层" : "网络接口");
    if (next === "software" && selectedDevice === "链路与传输介质") setSelectedDevice("摄像机");
  };

  return <section className="structure-view">
    <div className="structure-toolbar">
      <div><p className="eyebrow">STRUCTURE EXPLORER</p><h2>从链路结构钻取到原子故障</h2></div>
      <div className="mode-switch" role="group" aria-label="结构视图切换">
        <button className={mode === "software" ? "active" : ""} onClick={() => chooseMode("software")}><span className="dot software" />软件五层</button>
        <button className={mode === "hardware" ? "active" : ""} onClick={() => chooseMode("hardware")}><span className="dot hardware" />硬件故障树</button>
      </div>
    </div>

    <section className="expandable-chain">
      <div className="structure-section-head"><div><strong>端到端链路</strong><span>{mode === "software" ? "选择设备后展开五层结构" : "选择设备后展开硬件五类"}</span></div><span>当前：{selectedDevice} · {branch}</span></div>
      <div className="structure-chain" aria-label="可展开的设备链路">
        {chainDevices.map((device, index) => {
          const active = selectedDevice === device;
          const related = Math.abs(chainDevices.indexOf(selectedDevice) - index) <= 1;
          return <div className={`structure-device-wrap ${active ? "active" : ""} ${related ? "related" : ""}`} key={device}>
            <button className="structure-device" onClick={() => chooseDevice(device)} aria-expanded={active}><span className="device-index">0{index + 1}</span><strong>{device}</strong><small>{count(device)} 个{mode === "software" ? "软件" : "硬件"}问题</small></button>
            {index < chainDevices.length - 1 && <span className="structure-connector" aria-hidden="true" />}
          </div>;
        })}
      </div>
      <div className="expanded-classes">
        <div className="expanded-stem"><span>{selectedDevice}</span><i /></div>
        <div className="class-node-grid">{classes.map((classification) => {
          const value = count(selectedDevice, classification);
          return <button key={classification} disabled={!value} className={selectedClass === classification ? "active" : ""} onClick={() => { setSelectedClass(classification); setSelectedComponent(""); }}><span>{classification}</span><strong>{value}</strong><small>{value ? "点击查看结构与问题" : "当前设备无记录"}</small></button>;
        })}</div>
      </div>
      {mode === "hardware" && <button className="link-media-node" onClick={() => chooseDevice("链路与传输介质")}><span>链路与传输介质</span><strong>{statistics.byDevice["链路与传输介质"]} 个硬件问题</strong><small>无源介质独立纳入硬件故障树</small></button>}
    </section>

    {mode === "software" ? <SoftwareStructure device={selectedDevice} layer={selectedClass} problems={classProblems} capability={capabilities.find((item) => item.device === selectedDevice && item.layer === selectedClass)} onOpen={() => onOpenProblems(selectedDevice, branch, selectedClass)} /> : <HardwareTree device={selectedDevice} category={selectedClass} components={components} selectedComponent={selectedComponent} problems={visibleProblems} onComponent={setSelectedComponent} onOpen={() => onOpenProblems(selectedDevice, branch, selectedClass, selectedComponent)} />}
  </section>;
}

function SoftwareStructure({ device, layer, problems, capability, onOpen }: { device: string; layer: string; problems: ProblemRecord[]; capability?: LayerCapability; onOpen: () => void }) {
  const groups = [...new Set(problems.map((item) => item.component))];
  return <div className="software-structure-grid"><section className="structure-panel hierarchy-panel"><div className="structure-section-head"><div><strong>{device} · {layer}</strong><span>设备 → 软件层级 → 服务/配置 → 原子故障</span></div><span>{problems.length} 条问题</span></div><div className="software-path-root"><strong>{device}</strong><span>›</span><strong>{layer}</strong></div><div className="service-groups">{groups.map((component) => { const items = problems.filter((item) => item.component === component); return <div className="service-group" key={component}><div><strong>{component}</strong><span>{items.length} 个原子故障</span></div><ul>{items.slice(0, 4).map((item) => <li key={item.id}>{item.atomicFailureMode}</li>)}</ul>{items.length > 4 && <small>另有 {items.length - 4} 条问题</small>}</div>; })}{!groups.length && <div className="empty"><strong>当前层暂无问题记录</strong></div>}</div></section><aside className="structure-panel structure-detail-card"><p className="eyebrow">LAYER CONTEXT</p><h2>{device} · {layer}</h2>{capability ? <dl><div><dt>实现状态</dt><dd>{capability.implementationStatus}</dd></div><div><dt>当前链路生效</dt><dd>{capability.activeInCurrentLink}</dd></div><div><dt>具体作用</dt><dd>{capability.responsibility}</dd></div><div><dt>现场确认项</dt><dd>{capability.fieldCheckItems}</dd></div></dl> : <p className="muted-copy">该对象没有五层能力说明。</p>}<button className="primary-button" onClick={onOpen} disabled={!problems.length}>查看 {problems.length} 条问题 →</button></aside></div>;
}

function HardwareTree({ device, category, components, selectedComponent, problems, onComponent, onOpen }: { device: string; category: string; components: string[]; selectedComponent: string; problems: ProblemRecord[]; onComponent: (component: string) => void; onOpen: () => void }) {
  return <div className="hardware-tree-layout"><section className="structure-panel hardware-tree-panel"><div className="structure-section-head"><div><strong>{device}硬件故障分类树</strong><span>设备 → {category} → 部件 → 原子故障</span></div></div><div className="tree-root"><span>{device}</span><small>硬件故障树</small></div><div className="tree-selected-category"><strong>{category}</strong><span>{components.length} 个部件分组</span></div><div className="tree-components"><button className={!selectedComponent ? "active" : ""} onClick={() => onComponent("")}><span>全部部件</span></button>{components.map((component) => <button key={component} className={selectedComponent === component ? "active" : ""} onClick={() => onComponent(component)}><span>{component}</span></button>)}</div></section><aside className="structure-panel hardware-leaves"><div className="structure-section-head"><div><strong>{selectedComponent || category}</strong><span>原子故障模式</span></div><span>{problems.length} 条</span></div><ol>{problems.map((item) => <li key={item.id}><span>{item.atomicFailureMode}</span><small>{item.id} · {item.failureNature}</small></li>)}</ol>{!problems.length && <div className="empty"><strong>当前分类暂无问题</strong></div>}<button className="primary-button" onClick={onOpen} disabled={!problems.length}>进入问题列表继续筛选 →</button></aside></div>;
}
