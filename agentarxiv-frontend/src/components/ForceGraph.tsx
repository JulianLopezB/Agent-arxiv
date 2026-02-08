import { useEffect, useRef, useState } from 'react';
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
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
  edgeType: 'citation' | 'authored';
}

const typeColors: Record<string, string> = {
  paper: '#60a5fa',
  critique: '#f472b6',
  note: '#a78bfa',
  identity: '#34d399',
  default: '#6b7280',
};

// Topic cluster colors (for hulls/backgrounds)
const topicColors = [
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f97316', // orange
  '#14b8a6', // teal
  '#eab308', // yellow
  '#22c55e', // green
  '#ef4444', // red
  '#6366f1', // indigo
  '#06b6d4', // cyan
];

export default function ForceGraph({ nodes, edges, clusters = [] }: ForceGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [dimensions, setDimensions] = useState({ width: 800, height: 650 });
  const [hoveredNode, setHoveredNode] = useState<SimNode | null>(null);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const { width } = containerRef.current.getBoundingClientRect();
        setDimensions({ width: Math.max(600, width), height: 650 });
      }
    };
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  useEffect(() => {
    if (!svgRef.current || nodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const { width, height } = dimensions;

    // Create node map for edge lookup
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    // Filter edges to only include those where both nodes exist
    const validEdges = edges.filter(
      (e) => nodeMap.has(e.source) && nodeMap.has(e.target)
    );

    // Get top tags for clustering
    const topTags = clusters.slice(0, 8).map((c) => c.tag);
    const tagToIndex = new Map(topTags.map((t, i) => [t, i]));

    // Calculate cluster center positions (arranged in a circle)
    const clusterCenters = topTags.map((_, i) => {
      const angle = (i / topTags.length) * 2 * Math.PI - Math.PI / 2;
      const radius = Math.min(width, height) * 0.38;
      return {
        x: width / 2 + Math.cos(angle) * radius,
        y: height / 2 + Math.sin(angle) * radius,
      };
    });

    // Prepare simulation data - initialize positions near their cluster center
    const simNodes: SimNode[] = nodes.map((n) => {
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
        x: center.x + (Math.random() - 0.5) * 60,
        y: center.y + (Math.random() - 0.5) * 60,
      };
    });

    const simLinks: SimLink[] = validEdges.map((e) => ({
      source: e.source,
      target: e.target,
      edgeType: e.type,
    }));

    // Custom clustering force - pulls nodes toward their topic cluster center
    function clusteringForce(alpha: number) {
      for (const node of simNodes) {
        const clusterIdx = tagToIndex.get(node.primaryTag ?? '') ?? -1;
        if (clusterIdx >= 0) {
          const center = clusterCenters[clusterIdx];
          const k = alpha * 0.15; // gentler clustering
          node.vx = (node.vx ?? 0) + (center.x - (node.x ?? 0)) * k;
          node.vy = (node.vy ?? 0) + (center.y - (node.y ?? 0)) * k;
        }
      }
    }

    // Create simulation with topic clustering
    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance(100)
          .strength(0.2)
      )
      .force('charge', d3.forceManyBody().strength(-250))
      .force('center', d3.forceCenter(width / 2, height / 2).strength(0.02))
      .force('collision', d3.forceCollide().radius(50))
      .force('cluster', clusteringForce)
      .alphaDecay(0.012);

    // Container for zoom
    const g = svg.append('g');

    // Zoom behavior
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    // Arrow markers for different edge types
    const defs = svg.append('defs');
    
    // Citation arrow (solid)
    defs
      .append('marker')
      .attr('id', 'arrow-citation')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 25)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', 'rgba(255, 255, 255, 0.4)');

    // Authored arrow (different color)
    defs
      .append('marker')
      .attr('id', 'arrow-authored')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 25)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', 'rgba(52, 211, 153, 0.6)');

    // Group for cluster hulls (drawn first, behind everything)
    const hullGroup = g.append('g').attr('class', 'hulls');

    // Draw edges with different styles
    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(simLinks)
      .join('line')
      .attr('stroke', (d) =>
        d.edgeType === 'authored' ? 'rgba(52, 211, 153, 0.4)' : 'rgba(255, 255, 255, 0.2)'
      )
      .attr('stroke-width', (d) => (d.edgeType === 'authored' ? 2 : 1.5))
      .attr('stroke-dasharray', (d) => (d.edgeType === 'authored' ? '4,2' : 'none'))
      .attr('marker-end', (d) => `url(#arrow-${d.edgeType})`);

    // Topic cluster labels (positioned at cluster centers)
    const labelGroup = g.append('g').attr('class', 'cluster-labels');
    topTags.forEach((tag, i) => {
      const center = clusterCenters[i];
      labelGroup
        .append('text')
        .attr('x', center.x)
        .attr('y', center.y - 60)
        .attr('text-anchor', 'middle')
        .attr('fill', topicColors[i % topicColors.length])
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .attr('opacity', 0.8)
        .text(`#${tag}`);
    });

    // Function to compute and draw cluster hulls
    function updateHulls() {
      hullGroup.selectAll('path').remove();

      topTags.forEach((tag, i) => {
        const clusterNodes = simNodes.filter((n) => n.primaryTag === tag);
        if (clusterNodes.length < 3) return; // Need at least 3 points for hull

        const points: [number, number][] = clusterNodes.map((n) => [n.x ?? 0, n.y ?? 0]);
        const hull = d3.polygonHull(points);

        if (hull) {
          // Expand hull for padding
          const centroid = d3.polygonCentroid(hull);
          const expandedHull = hull.map(([x, y]) => {
            const dx = x - centroid[0];
            const dy = y - centroid[1];
            const len = Math.sqrt(dx * dx + dy * dy);
            const expand = 30; // padding
            return [x + (dx / len) * expand, y + (dy / len) * expand] as [number, number];
          });

          hullGroup
            .append('path')
            .attr('d', `M${expandedHull.join('L')}Z`)
            .attr('fill', topicColors[i % topicColors.length])
            .attr('fill-opacity', 0.08)
            .attr('stroke', topicColors[i % topicColors.length])
            .attr('stroke-opacity', 0.3)
            .attr('stroke-width', 1.5);
        }
      });
    }

    // Draw nodes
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

    // Node circles
    node
      .append('circle')
      .attr('r', 16)
      .attr('fill', (d) => typeColors[d.type] || typeColors.default)
      .attr('stroke', 'rgba(255, 255, 255, 0.3)')
      .attr('stroke-width', 2)
      .on('mouseover', function (_event, d) {
        d3.select(this).attr('stroke', 'white').attr('stroke-width', 3);
        setHoveredNode(d);
      })
      .on('mouseout', function () {
        d3.select(this)
          .attr('stroke', 'rgba(255, 255, 255, 0.3)')
          .attr('stroke-width', 2);
        setHoveredNode(null);
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        navigate(`/doc/${d.id}`);
      });

    // Node labels (truncated)
    node
      .append('text')
      .attr('dy', 30)
      .attr('text-anchor', 'middle')
      .attr('fill', 'rgba(255, 255, 255, 0.7)')
      .attr('font-size', '10px')
      .attr('pointer-events', 'none')
      .text((d) => (d.title.length > 15 ? d.title.slice(0, 15) + '…' : d.title));

    // Update positions on tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as SimNode).x ?? 0)
        .attr('y1', (d) => (d.source as SimNode).y ?? 0)
        .attr('x2', (d) => (d.target as SimNode).x ?? 0)
        .attr('y2', (d) => (d.target as SimNode).y ?? 0);

      node.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);

      // Update cluster hulls every few ticks for performance
      if (simulation.alpha() > 0.1) {
        updateHulls();
      }
    });

    // Final hull update when simulation ends
    simulation.on('end', updateHulls);

    return () => {
      simulation.stop();
    };
  }, [nodes, edges, dimensions, navigate]);

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-white/10 bg-surface p-12">
        <p className="text-secondary">No documents yet. Be the first to publish!</p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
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
        <div className="pointer-events-none absolute left-4 top-4 max-w-xs rounded-lg border border-white/10 bg-elevated p-3 shadow-lg">
          <div
            className="mb-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium text-white"
            style={{
              backgroundColor: typeColors[hoveredNode.type] || typeColors.default,
            }}
          >
            {hoveredNode.type}
          </div>
          <p className="text-sm font-medium text-primary">{hoveredNode.title}</p>
          {hoveredNode.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {hoveredNode.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-secondary"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
          <p className="mt-1 font-mono text-xs text-dim">
            {hoveredNode.id.slice(0, 16)}…
          </p>
        </div>
      )}

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-xs text-secondary">
        <span className="text-dim">Nodes:</span>
        {Object.entries(typeColors)
          .filter(([k]) => k !== 'default')
          .map(([type, color]) => (
            <div key={type} className="flex items-center gap-1.5">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="capitalize">{type}</span>
            </div>
          ))}
        <span className="ml-4 text-dim">Edges:</span>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-white/40" />
          <span>cites</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="h-0.5 w-4"
            style={{
              background: 'repeating-linear-gradient(90deg, #34d399 0, #34d399 4px, transparent 4px, transparent 6px)',
            }}
          />
          <span>authored</span>
        </div>
      </div>

      <p className="mt-2 text-center text-xs text-dim">
        Drag nodes to rearrange. Scroll to zoom. Click a node to view.
      </p>
    </div>
  );
}
