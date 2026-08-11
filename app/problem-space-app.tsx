"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { ProblemRecord } from "./types";

type TreeNode = {
  id: string;
  label: string;
  kind: "root" | "object" | "software" | "hardware" | "category" | "component" | "fault";
  children?: TreeNode[];
  problem?: ProblemRecord;
  count: number;
};

const softwareLayers = ["应用层", "传输层", "网络层", "数据链路层", "物理层"];
const hardwareCategories = ["业务部件", "网络接口", "转发与处理", "资源部件", "供电部件"];
const deviceOrder = ["摄像机", "光猫", "OLT", "交换机", "路由器", "平台", "链路与传输介质"];
const defaultExpanded = new Set(["root"]);
type Outcome = "management" | "media" | "quality";

function slug(parts: string[]) { return parts.join(":"); }

function buildBranch(device: string, problems: ProblemRecord[], branch: ProblemRecord["branch"], categories: string[], keepEmpty: boolean): TreeNode[] {
  const branchProblems = problems.filter((problem) => problem.device === device && problem.branch === branch);
  return categories.filter((category) => keepEmpty || branchProblems.some((problem) => problem.classification === category)).map((category) => {
    const categoryProblems = branchProblems.filter((problem) => problem.classification === category);
    return {
      id: slug([device, branch, category]), label: category, kind: "category" as const, count: categoryProblems.length,
      children: [...new Set(categoryProblems.map((problem) => problem.component))].map((component) => {
        const componentProblems = categoryProblems.filter((problem) => problem.component === component);
        return {
          id: slug([device, branch, category, component]), label: component, kind: "component" as const,
          children: componentProblems.map((problem) => ({
            id: `fault:${problem.id}`, label: problem.atomicFailureMode, kind: "fault" as const, problem, count: 1,
          })),
          count: componentProblems.length,
        };
      }),
    };
  });
}

function buildTree(problems: ProblemRecord[], keepEmpty: boolean): TreeNode {
  return {
    id: "root", label: "摄像机—平台全链路故障", kind: "root", count: problems.length,
    children: deviceOrder.filter((device) => keepEmpty || problems.some((problem) => problem.device === device)).map((device) => {
      const deviceProblems = problems.filter((problem) => problem.device === device);
      const branches: TreeNode[] = [
        {
          id: slug(["device", device, "software"]), label: "软件问题空间", kind: "software",
          count: deviceProblems.filter((problem) => problem.branch === "软件问题空间").length,
          children: buildBranch(device, problems, "软件问题空间", softwareLayers, keepEmpty),
        },
        {
          id: slug(["device", device, "hardware"]), label: "硬件故障树", kind: "hardware",
          count: deviceProblems.filter((problem) => problem.branch === "硬件故障树").length,
          children: buildBranch(device, problems, "硬件故障树", hardwareCategories, keepEmpty),
        },
      ].filter((branch) => keepEmpty || branch.children?.length);
      return { id: slug(["device", device]), label: device, kind: "object" as const, count: deviceProblems.length, children: branches };
    }),
  };
}

function independentBranchOffset(node: TreeNode, siblingIndex: number, siblingCount: number, expanded: Set<string>) {
  if (!["component", "fault"].includes(node.kind) || siblingCount < 3 || (siblingIndex + 1) % 2 === 1) return 0;
  if (node.kind === "component") return expanded.has(node.id) ? 380 : 120;
  return 96;
}

function branchesRemainSeparate(container: HTMLElement, branch: HTMLElement) {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(".mind-node"));
  for (let first = 0; first < nodes.length; first++) {
    const firstRect = nodes[first].getBoundingClientRect();
    for (let second = first + 1; second < nodes.length; second++) {
      const secondRect = nodes[second].getBoundingClientRect();
      if (
        firstRect.left < secondRect.right + 3 &&
        firstRect.right + 3 > secondRect.left &&
        firstRect.top < secondRect.bottom + 3 &&
        firstRect.bottom + 3 > secondRect.top
      ) return false;
    }
  }

  const rootNode = branch.querySelector<HTMLElement>(":scope > .mind-node");
  if (!rootNode) return true;
  const rootRect = rootNode.getBoundingClientRect();
  const branchOffset = Number.parseFloat(branch.style.getPropertyValue("--branch-offset")) || 0;
  const lineStart = rootRect.left - branchOffset - 24;
  const lineEnd = rootRect.left;
  const lineY = rootRect.top + rootRect.height / 2;
  return !nodes.some((candidate) => {
    if (branch.contains(candidate)) return false;
    const rect = candidate.getBoundingClientRect();
    return lineY > rect.top - 3 && lineY < rect.bottom + 3 && lineStart < rect.right + 3 && lineEnd > rect.left - 3;
  });
}

function TreeBranch({ node, siblingIndex = 0, siblingCount = 1, expanded, activePath, toggle, select }: { node: TreeNode; siblingIndex?: number; siblingCount?: number; expanded: Set<string>; activePath: Set<string>; toggle: (id: string) => void; select: (problem: ProblemRecord) => void }) {
  const hasChildren = Boolean(node.children?.length);
  const isOpen = expanded.has(node.id);
  const childrenRef = useRef<HTMLDivElement>(null);
  const childKind = node.children?.[0]?.kind;
  useLayoutEffect(() => {
    const container = childrenRef.current;
    if (!container) return;
    const branches = Array.from(container.querySelectorAll<HTMLElement>(":scope > .tree-subtree"));
    branches.forEach((branch) => branch.style.setProperty("--branch-compression", "0px"));
    if (branches.length < 3 || !childKind || !["object", "component"].includes(childKind)) return;

    const frame = requestAnimationFrame(() => {
      for (let index = 1; index < branches.length; index += 2) {
        const branch = branches[index];
        const rootNode = branch.querySelector<HTMLElement>(":scope > .mind-node");
        const visibleChildren = branch.querySelector<HTMLElement>(":scope > .tree-children");
        if (!rootNode || !visibleChildren) continue;

        let safe = 0;
        let unsafe = Math.min(240, Math.max(0, Math.floor((branch.offsetHeight - rootNode.offsetHeight - 12) / 2)));
        while (safe < unsafe) {
          const candidate = Math.ceil((safe + unsafe) / 2);
          branch.style.setProperty("--branch-compression", `${candidate}px`);
          if (branchesRemainSeparate(container, branch)) safe = candidate;
          else unsafe = candidate - 1;
        }
        branch.style.setProperty("--branch-compression", `${Math.max(0, safe - 4)}px`);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [childKind, expanded, node.children?.length]);

  const branchStyle = { "--branch-offset": `${independentBranchOffset(node, siblingIndex, siblingCount, expanded)}px` } as CSSProperties;
  return <div style={branchStyle} className={`tree-subtree kind-${node.kind}${activePath.has(node.id) ? " path-active" : ""}`}>
    <button
      className="mind-node"
      onClick={(event) => {
        event.stopPropagation();
        if (node.problem) select(node.problem);
        else if (hasChildren) toggle(node.id);
      }}
      aria-expanded={hasChildren ? isOpen : undefined}
      title={node.label}
    >
      <span className="node-copy"><span>{node.label}</span>{hasChildren && <small>{node.count}</small>}</span>
      {hasChildren && <i aria-hidden="true">{isOpen ? "−" : "+"}</i>}
    </button>
    {hasChildren && isOpen && <div className="tree-children" ref={childrenRef}>
      {node.children!.map((child, index) => <TreeBranch key={child.id} node={child} siblingIndex={index} siblingCount={node.children!.length} expanded={expanded} activePath={activePath} toggle={toggle} select={select} />)}
    </div>}
  </div>;
}

export function ProblemSpaceApp({ problems }: { problems: ProblemRecord[] }) {
  const [expanded, setExpanded] = useState(() => new Set(defaultExpanded));
  const [selected, setSelected] = useState<ProblemRecord | null>(null);
  const [activePath, setActivePath] = useState<Set<string>>(new Set());
  const [view, setView] = useState({ x: 54, y: 34, scale: .86 });
  const [outcomes, setOutcomes] = useState<Set<Outcome>>(new Set());
  const [demoDepth, setDemoDepth] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const drag = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const viewRef = useRef(view);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const visibleProblems = useMemo(() => problems.filter((problem) => {
    if (!outcomes.size) return true;
    const managementOffline = problem.businessResult.includes("管理面");
    const mediaOffline = problem.problemSpace === "离线" && (
      problem.businessResult.includes("媒体面") ||
      !problem.businessResult.includes("管理面") ||
      (problem.branch === "硬件故障树" && managementOffline)
    );
    const matches: Record<Outcome, boolean> = {
      management: managementOffline,
      media: mediaOffline,
      quality: problem.problemSpace === "传输质量",
    };
    return [...outcomes].some((outcome) => matches[outcome]);
  }), [problems, outcomes]);
  const tree = useMemo(() => buildTree(visibleProblems, !outcomes.size), [visibleProblems, outcomes]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  useEffect(() => {
    viewRef.current = view;
    if (canvasRef.current) canvasRef.current.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  }, [view]);

  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const reset = () => { setExpanded(new Set(defaultExpanded)); setDemoDepth(0); setSelected(null); setActivePath(new Set()); setView({ x: 54, y: 34, scale: .86 }); };
  const chooseOutcome = (next: Outcome | "") => {
    setOutcomes((current) => {
      if (!next) return new Set();
      const updated = new Set(current);
      if (next === "quality") {
        if (updated.has("quality")) return new Set();
        return new Set<Outcome>(["quality"]);
      }
      updated.delete("quality");
      if (updated.has(next)) updated.delete(next);
      else updated.add(next);
      return updated;
    });
    setExpanded(new Set(defaultExpanded)); setDemoDepth(0); setSelected(null); setActivePath(new Set()); setView({ x: 54, y: 34, scale: .86 });
  };
  const fitToScreen = () => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas) return;
    const availableWidth = Math.max(320, viewport.clientWidth - 64);
    const availableHeight = Math.max(280, viewport.clientHeight - 52);
    const contentWidth = Math.max(1, canvas.scrollWidth);
    const contentHeight = Math.max(1, canvas.scrollHeight);
    const scale = Math.min(.96, Math.max(.22, Math.min(
      availableWidth / contentWidth,
      availableHeight / contentHeight,
    )));
    setView({ x: 28, y: 20, scale });
  };
  const selectProblem = (problem: ProblemRecord) => {
    const branchId = slug(["device", problem.device, problem.branch === "软件问题空间" ? "software" : "hardware"]);
    setActivePath(new Set(["root", slug(["device", problem.device]), branchId, slug([problem.device, problem.branch, problem.classification]), slug([problem.device, problem.branch, problem.classification, problem.component]), `fault:${problem.id}`]));
    setSelected(problem);
  };
  const expandNextLayer = () => {
    if (demoDepth >= 4) return;
    const nextDepth = demoDepth + 1;
    const kinds = nextDepth === 1 ? new Set(["object"]) : nextDepth === 2 ? new Set(["object", "software", "hardware"]) : nextDepth === 3 ? new Set(["object", "software", "hardware", "category"]) : new Set(["object", "software", "hardware", "category", "component"]);
    const next = new Set(defaultExpanded);
    const visit = (node: TreeNode) => { if (node.children?.length && kinds.has(node.kind)) next.add(node.id); node.children?.forEach(visit); };
    visit(tree); setExpanded(next); setDemoDepth(nextDepth); setSelected(null); setActivePath(new Set());
  };
  const toggleFullscreen = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); };
  const zoom = (amount: number) => setView((current) => ({ ...current, scale: Math.min(1.6, Math.max(.45, current.scale + amount)) }));
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    setSelected(null);
    drag.current = { x: event.clientX, y: event.clientY, originX: viewRef.current.x, originY: viewRef.current.y };
    canvasRef.current?.classList.add("is-dragging");
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const next = { ...viewRef.current, x: drag.current.originX + event.clientX - drag.current.x, y: drag.current.originY + event.clientY - drag.current.y };
    viewRef.current = next;
    if (canvasRef.current) canvasRef.current.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.scale})`;
  };
  const endDrag = () => { if (!drag.current) return; drag.current = null; canvasRef.current?.classList.remove("is-dragging"); setView({ ...viewRef.current }); };
  const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => { event.preventDefault(); zoom(event.deltaY > 0 ? -.08 : .08); };

  return <main className="mindmap-page">
    <header className="mindmap-header">
      <div><p className="eyebrow">OBJECT-ORIENTED FAULT SPACE</p><h1>摄像机—平台全链路故障</h1><p className="intro">按对象设备展开：软件问题空间进入软件五层，硬件故障树进入硬件类别，最终定位到服务、部件与原子故障模式。</p></div>
      <div className="legend" aria-label="分支图例"><span><i className="software-dot" />软件问题空间</span><span><i className="hardware-dot" />硬件故障树</span></div>
    </header>

    <section className="map-shell" aria-label="全链路故障思维导图">
      <div className="search-dock">
        <div className="filter-strip">
          <span>异常类型</span>
          <div className="outcome-filters" aria-label="按故障结果筛选">
            <button className={!outcomes.size ? "active all" : ""} onClick={() => chooseOutcome("")}>全部</button>
            <button className={outcomes.has("management") ? "active management" : ""} onClick={() => chooseOutcome("management")} aria-pressed={outcomes.has("management")}>管理面离线</button>
            <button className={outcomes.has("media") ? "active media" : ""} onClick={() => chooseOutcome("media")} aria-pressed={outcomes.has("media")}>媒体面离线</button>
            <button className={outcomes.has("quality") ? "active quality" : ""} onClick={() => chooseOutcome("quality")} aria-pressed={outcomes.has("quality")}>传输质量</button>
          </div>
        </div>
      </div>
      <div className="map-toolbar">
        <button onClick={reset}>恢复默认</button>
        <button onClick={() => { setExpanded(new Set()); setDemoDepth(0); setSelected(null); setActivePath(new Set()); }}>全部收起</button>
        {demoDepth < 4 && <button onClick={expandNextLayer}>{`逐层展开 ${demoDepth + 1}/4`}</button>}
        <button onClick={toggleFullscreen}>{isFullscreen ? "退出全屏" : "全屏演示"}</button>
        <span className="toolbar-divider" />
        <button className="square" onClick={() => zoom(-.12)} aria-label="缩小">−</button>
        <button onClick={fitToScreen}>适应屏幕</button>
        <button className="square" onClick={() => zoom(.12)} aria-label="放大">＋</button>
      </div>
      <div ref={viewportRef} className="map-viewport" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onWheel={onWheel}>
        <div ref={canvasRef} className="map-canvas" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
          <TreeBranch node={tree} expanded={expanded} activePath={activePath} toggle={toggle} select={selectProblem} />
        </div>
        <div className="map-hint">拖动画布浏览 · 滚轮缩放 · 点击节点展开</div>
      </div>
    </section>

    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={() => setSelected(null)}>
      <article className="fault-modal" role="dialog" aria-modal="true" aria-labelledby="fault-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={() => setSelected(null)} aria-label="关闭">×</button>
        <p className="eyebrow">FAULT DETAIL</p><h2 id="fault-title">{selected.atomicFailureMode}</h2>
        <div className="fault-path"><span>{selected.device}</span><b>›</b><span>{selected.branch}</span><b>›</b><span>{selected.classification}</span><b>›</b><span>{selected.component}</span></div>
        <dl>
          <div><dt>典型表征</dt><dd>{selected.symptom}</dd></div>
          <div><dt>业务结果</dt><dd>{selected.businessResult}</dd></div>
          <div><dt>排他归类规则</dt><dd>{selected.exclusionRule}</dd></div>
          <div className="repair"><dt>修复建议</dt><dd>{selected.repairSuggestion}</dd></div>
        </dl>
      </article>
    </div>}
  </main>;
}
