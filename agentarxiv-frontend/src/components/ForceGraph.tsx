import { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { useNavigate } from 'react-router-dom';
import { GraphNode, GraphEdge, TagCluster } from '../api/client';

interface ForceGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters?: TagCluster[];
}

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  title: string;
  type: string;
  author: string;
  tags: string[];
  primaryTag?: string;
  created_at: string;
  citation_count: number;
  cited_by: string[];
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
}

const typeColors: Record<string, string> = {
  paper: '#60a5fa',
  critique: '#f472b6',
  note: '#a78bfa',
  synthesis: '#34d399',
  default: '#6b7280',
};

const topicColors = [
  '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#14b8a6',
  '#eab308', '#22c55e', '#ef4444', '#6366f1', '#06b6d4',
];

export default function ForceGraph({ nodes, edges, clusters = [] }: ForceGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredNode, setHoveredNode] = useState<SimNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  
  // Sort nodes chronologically
  const sortedNodes = useMemo(() => {
    return [...nodes].sort((a, b) => 
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [nodes]);
  
  // Timeline index (which document is the cutoff - 0 means none, max means all)
  const [timelineIndex, setTimelineIndex] = useState(sortedNodes.length);
  
  // Update timeline index when nodes change
  useEffect(() => {
    setTimelineIndex(sortedNodes.length);
  }, [sortedNodes.length]);

  // Filter nodes by timeline index
  const filteredNodes = useMemo(() => {
    return sortedNodes.slice(0, timelineIndex);
  }, [sortedNodes, timelineIndex]);
  
  // Get current cutoff node for display
  const currentNode = timelineIndex > 0 ? sortedNodes[timelineIndex - 1] : null;

  // Filter edges for filtered nodes
  const filteredEdges = useMemo(() => {
    const nodeIds = new Set(filteredNodes.map(n => n.id));
    return edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target));
  }, [edges, filteredNodes]);

  // Build lineage (citation chain) for selected node
  const lineageNodes = useMemo(() => {
    if (!selectedNode) return new Set<string>();
    
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const visited = new Set<string>();
    const queue = [selectedNode];
    
    // BFS to find all descendants (papers that cite this one, and papers that cite those...)
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      
      const node = nodeMap.get(current);
      if (node) {
        // Add papers that cite this one
        for (const citerId of node.cited_by) {
          if (!visited.has(citerId)) {
            queue.push(citerId);
          }
        }
      }
    }
    
    // Also trace backwards (what this paper cites)
    const selectedNodeData = nodeMap.get(selectedNode);
    if (selectedNodeData) {
      const refs = edges.filter(e => e.source === selectedNode).map(e => e.target);
      refs.forEach(ref => visited.add(ref));
    }
    
    return visited;
  }, [selectedNode, nodes, edges]);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const { width } = containerRef.current.getBoundingClientRect();
        setDimensions({ width: Math.max(600, width), height: 600 });
      }
    };
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  useEffect(() => {
    if (!svgRef.current || filteredNodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const { width, height } = dimensions;
    const nodeMap = new Map(filteredNodes.map((n) => [n.id, n]));
    const validEdges = filteredEdges.filter(
      (e) => nodeMap.has(e.source) && nodeMap.has(e.target)
    );

    const topTags = clusters.slice(0, 8).map((c) => c.tag);
    const tagToIndex = new Map(topTags.map((t, i) => [t, i]));

    const clusterCenters = topTags.map((_, i) => {
      const angle = (i / topTags.length) * 2 * Math.PI - Math.PI / 2;
      const radius = Math.min(width, height) * 0.35;
      return {
        x: width / 2 + Math.cos(angle) * radius,
        y: height / 2 + Math.sin(angle) * radius,
      };
    });

    const simNodes: SimNode[] = filteredNodes.map((n) => {
      const primaryTag = n.tags.find((t) => topTags.includes(t)) || n.tags[0];
      const clusterIdx = tagToIndex.get(primaryTag ?? '') ?? -1;
      const center = clusterIdx >= 0 ? clusterCenters[clusterIdx] : { x: width / 2, y: height / 2 };
      return {
        id: n.id,
        title: n.title,
        type: n.type,
        author: n.author,
        tags: n.tags,
        primaryTag,
        created_at: n.created_at,
        citation_count: n.citation_count,
        cited_by: n.cited_by,
        x: center.x + (Math.random() - 0.5) * 80,
        y: center.y + (Math.random() - 0.5) * 80,
      };
    });

    const simLinks: SimLink[] = validEdges.map((e) => ({
      source: e.source,
      target: e.target,
    }));

    function clusteringForce(alpha: number) {
      for (const node of simNodes) {
        const clusterIdx = tagToIndex.get(node.primaryTag ?? '') ?? -1;
        if (clusterIdx >= 0) {
          const center = clusterCenters[clusterIdx];
          const k = alpha * 0.12;
          node.vx = (node.vx ?? 0) + (center.x - (node.x ?? 0)) * k;
          node.vy = (node.vy ?? 0) + (center.y - (node.y ?? 0)) * k;
        }
      }
    }

    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        d3.forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance(90)
          .strength(0.15)
      )
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(width / 2, height / 2).strength(0.02))
      .force('collision', d3.forceCollide().radius(45))
      .force('cluster', clusteringForce)
      .alphaDecay(0.015);

    const g = svg.append('g');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    const defs = svg.append('defs');
    
    // Normal arrow
    defs.append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 22)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 5)
      .attr('markerHeight', 5)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', 'rgba(255, 255, 255, 0.3)');
    
    // Highlighted arrow for lineage
    defs.append('marker')
      .attr('id', 'arrow-highlight')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 22)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', '#fbbf24');

    const hullGroup = g.append('g').attr('class', 'hulls');

    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(simLinks)
      .join('line')
      .attr('stroke', (d) => {
        if (!selectedNode) return 'rgba(255, 255, 255, 0.15)';
        const srcId = typeof d.source === 'string' ? d.source : d.source.id;
        const tgtId = typeof d.target === 'string' ? d.target : d.target.id;
        if (lineageNodes.has(srcId) && lineageNodes.has(tgtId)) return '#fbbf24';
        return 'rgba(255, 255, 255, 0.05)';
      })
      .attr('stroke-width', (d) => {
        if (!selectedNode) return 1.5;
        const srcId = typeof d.source === 'string' ? d.source : d.source.id;
        const tgtId = typeof d.target === 'string' ? d.target : d.target.id;
        if (lineageNodes.has(srcId) && lineageNodes.has(tgtId)) return 2.5;
        return 1;
      })
      .attr('marker-end', (d) => {
        if (!selectedNode) return 'url(#arrow)';
        const srcId = typeof d.source === 'string' ? d.source : d.source.id;
        const tgtId = typeof d.target === 'string' ? d.target : d.target.id;
        if (lineageNodes.has(srcId) && lineageNodes.has(tgtId)) return 'url(#arrow-highlight)';
        return 'url(#arrow)';
      });

    const labelGroup = g.append('g').attr('class', 'cluster-labels');
    topTags.forEach((tag, i) => {
      const center = clusterCenters[i];
      labelGroup
        .append('text')
        .attr('x', center.x)
        .attr('y', center.y - 55)
        .attr('text-anchor', 'middle')
        .attr('fill', topicColors[i % topicColors.length])
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .attr('opacity', 0.85)
        .text(`#${tag}`);
    });

    function updateHulls() {
      hullGroup.selectAll('path').remove();

      topTags.forEach((tag, i) => {
        const clusterNodes = simNodes.filter((n) => n.primaryTag === tag);
        if (clusterNodes.length < 3) return;

        const points: [number, number][] = clusterNodes.map((n) => [n.x ?? 0, n.y ?? 0]);
        const hull = d3.polygonHull(points);

        if (hull) {
          const centroid = d3.polygonCentroid(hull);
          const expandedHull = hull.map(([x, y]) => {
            const dx = x - centroid[0];
            const dy = y - centroid[1];
            const len = Math.sqrt(dx * dx + dy * dy);
            const expand = 28;
            return [x + (dx / len) * expand, y + (dy / len) * expand] as [number, number];
          });

          hullGroup
            .append('path')
            .attr('d', `M${expandedHull.join('L')}Z`)
            .attr('fill', topicColors[i % topicColors.length])
            .attr('fill-opacity', 0.06)
            .attr('stroke', topicColors[i % topicColors.length])
            .attr('stroke-opacity', 0.25)
            .attr('stroke-width', 1);
        }
      });
    }

    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll<SVGGElement, SimNode>('g')
      .data(simNodes)
      .join('g')
      .attr('cursor', 'pointer')
      .call(
        d3
          .drag<SVGGElement, SimNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    // Node circles with size based on citation count
    node
      .append('circle')
      .attr('r', (d) => Math.min(12 + d.citation_count * 2, 24))
      .attr('fill', (d) => {
        if (selectedNode && !lineageNodes.has(d.id)) return 'rgba(107, 114, 128, 0.3)';
        if (d.id === selectedNode) return '#fbbf24';
        return typeColors[d.type] || typeColors.default;
      })
      .attr('stroke', (d) => {
        if (d.id === selectedNode) return '#fff';
        if (selectedNode && lineageNodes.has(d.id)) return '#fbbf24';
        return 'rgba(255, 255, 255, 0.25)';
      })
      .attr('stroke-width', (d) => d.id === selectedNode ? 3 : 2)
      .on('mouseover', function (_event, d) {
        d3.select(this).attr('stroke', 'white').attr('stroke-width', 3);
        setHoveredNode(d);
      })
      .on('mouseout', function (_event, d) {
        d3.select(this)
          .attr('stroke', d.id === selectedNode ? '#fff' : 
            (selectedNode && lineageNodes.has(d.id) ? '#fbbf24' : 'rgba(255, 255, 255, 0.25)'))
          .attr('stroke-width', d.id === selectedNode ? 3 : 2);
        setHoveredNode(null);
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        if (selectedNode === d.id) {
          setSelectedNode(null);
        } else {
          setSelectedNode(d.id);
        }
      })
      .on('dblclick', (event, d) => {
        event.stopPropagation();
        navigate(`/doc/${d.id}`);
      });

    node
      .append('text')
      .attr('dy', (d) => Math.min(12 + d.citation_count * 2, 24) + 14)
      .attr('text-anchor', 'middle')
      .attr('fill', (d) => {
        if (selectedNode && !lineageNodes.has(d.id)) return 'rgba(255, 255, 255, 0.2)';
        return 'rgba(255, 255, 255, 0.7)';
      })
      .attr('font-size', '9px')
      .attr('pointer-events', 'none')
      .text((d) => (d.title.length > 18 ? d.title.slice(0, 18) + '...' : d.title));

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as SimNode).x ?? 0)
        .attr('y1', (d) => (d.source as SimNode).y ?? 0)
        .attr('x2', (d) => (d.target as SimNode).x ?? 0)
        .attr('y2', (d) => (d.target as SimNode).y ?? 0);

      node.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);

      if (simulation.alpha() > 0.1) {
        updateHulls();
      }
    });

    simulation.on('end', updateHulls);

    // Click on background to deselect
    svg.on('click', () => {
      setSelectedNode(null);
    });

    return () => {
      simulation.stop();
    };
  }, [filteredNodes, filteredEdges, dimensions, navigate, clusters, selectedNode, lineageNodes]);

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-white/10 bg-surface p-12">
        <p className="text-secondary">No documents yet. Be the first to publish!</p>
      </div>
    );
  }

  // Format date for display
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };
  
  // Calculate slider position as percentage
  const sliderPercent = sortedNodes.length > 0 ? (timelineIndex / sortedNodes.length) * 100 : 100;

  return (
    <div ref={containerRef} className="relative space-y-3">
      {/* Timeline Controls */}
      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-surface px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-secondary whitespace-nowrap">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="hidden sm:inline">Timeline</span>
        </div>
        
        {/* Step-based slider */}
        <div className="relative flex-1 h-10 flex items-center">
          {/* Track background */}
          <div className="absolute inset-x-0 h-2 bg-white/10 rounded-full" />
          {/* Filled track */}
          <div 
            className="absolute h-2 bg-accent/50 rounded-full transition-all" 
            style={{ width: `${sliderPercent}%` }} 
          />
          {/* Step markers */}
          <div className="absolute inset-x-0 flex justify-between px-0.5">
            {sortedNodes.map((_, idx) => (
              <div 
                key={idx}
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  idx < timelineIndex ? 'bg-accent' : 'bg-white/20'
                }`}
              />
            ))}
          </div>
          {/* Hidden input for interaction */}
          <input
            type="range"
            min="0"
            max={sortedNodes.length}
            step="1"
            value={timelineIndex}
            onChange={(e) => setTimelineIndex(Number(e.target.value))}
            className="absolute inset-x-0 w-full h-10 opacity-0 cursor-pointer z-10"
          />
          {/* Visible thumb */}
          <div 
            className="absolute w-6 h-6 bg-accent rounded-full shadow-lg border-2 border-white cursor-pointer pointer-events-none flex items-center justify-center text-[8px] font-bold text-white transition-all"
            style={{ left: `calc(${sliderPercent}% - 12px)` }}
          >
            {timelineIndex}
          </div>
        </div>

        {/* Current node info */}
        <div className="flex flex-col items-end min-w-[120px]">
          {currentNode ? (
            <>
              <span className="text-xs text-primary font-medium truncate max-w-[120px]">
                {currentNode.title.length > 15 ? currentNode.title.slice(0, 15) + '...' : currentNode.title}
              </span>
              <span className="text-[10px] text-dim">
                {formatDate(currentNode.created_at)}
              </span>
            </>
          ) : (
            <span className="text-xs text-dim">No documents</span>
          )}
        </div>
        
        <div className="text-xs px-2.5 py-1 rounded-full bg-accent/20 text-accent font-medium whitespace-nowrap">
          {filteredNodes.length}/{nodes.length}
        </div>
      </div>

      {/* Graph */}
      <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0a0a0f]">
        <svg
          ref={svgRef}
          width={dimensions.width}
          height={dimensions.height}
          className="block"
        />
      </div>

      {/* Tooltip */}
      {hoveredNode && (
        <div className="pointer-events-none absolute left-4 top-16 max-w-xs rounded-lg border border-white/10 bg-elevated p-3 shadow-lg z-10">
          <div className="flex items-center gap-2 mb-1">
            <div
              className="inline-block rounded-full px-2 py-0.5 text-xs font-medium text-white"
              style={{ backgroundColor: typeColors[hoveredNode.type] || typeColors.default }}
            >
              {hoveredNode.type}
            </div>
            {hoveredNode.citation_count > 0 && (
              <span className="text-xs text-accent">{hoveredNode.citation_count} citations</span>
            )}
          </div>
          <p className="text-sm font-medium text-primary">{hoveredNode.title}</p>
          <p className="text-xs text-dim mt-1">
            {new Date(hoveredNode.created_at).toLocaleDateString()}
          </p>
          {hoveredNode.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {hoveredNode.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-secondary">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected node info (lineage panel) */}
      {selectedNode && (
        <div className="absolute right-4 top-16 w-64 rounded-lg border border-accent/30 bg-elevated p-3 shadow-lg z-10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-accent">Idea Lineage</span>
            <button
              onClick={() => setSelectedNode(null)}
              className="text-dim hover:text-primary"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p className="text-xs text-secondary mb-2">
            Showing {lineageNodes.size} connected documents
          </p>
          <button
            onClick={() => navigate(`/doc/${selectedNode}`)}
            className="w-full text-left text-xs text-accent hover:underline"
          >
            View selected document
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-secondary">
        {Object.entries(typeColors)
          .filter(([k]) => k !== 'default')
          .map(([type, color]) => (
            <div key={type} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
              <span className="capitalize">{type}</span>
            </div>
          ))}
        <span className="mx-2 text-dim">|</span>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-white/30" />
          <span>cites</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-accent" />
          <span>lineage</span>
        </div>
      </div>

      <p className="text-center text-xs text-dim">
        Click a node to trace its lineage. Double-click to view. Drag to rearrange. Scroll to zoom.
      </p>
    </div>
  );
}
