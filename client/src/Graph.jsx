import cytoscape from 'cytoscape'
import { useEffect, useRef, useState, useMemo } from 'react'
import { ZoomIn, ZoomOut, Maximize, Focus, Download, RotateCcw } from 'lucide-react'
import { adjacency, bfs, pathTo } from '../../shared/graph'
const palette = {
  file: '#68cffa',
  package: '#b59bfe',
  function: '#60e8b0',
  component: '#f5c778',
  class: '#ef9bb1',
  method: '#93aefb',
  selected: '#fff1a1',
  direct: '#fb8876',
  indirect: '#f6bc55',
  uncertain: '#c795ff',
  cycle: '#ff7b91',
  path: '#67f0ba',
}
const empty = []
const layout = {
  name: 'breadthfirst',
  directed: false,
  spacingFactor: 1.18,
  padding: 26,
  avoidOverlap: true,
}
export default function Graph({
  graph,
  selected,
  onSelect,
  mode = 'files',
  preview = false,
  impact,
  hidden = empty,
}) {
  const canvas = useRef(),
    box = useRef(),
    cy = useRef(),
    pick = useRef()
  pick.current = onSelect
  const [localSelection, focusNode] = useState('')
  selected = onSelect || impact ? selected : localSelection || selected
  const [external, setExternal] = useState(() =>
      graph.nodes.some((n) => n.id === selected && n.type === 'package'),
    ),
    [show, setShow] = useState('all'),
    [edge, setEdge] = useState(''),
    [type, setType] = useState(''),
    [end, setEnd] = useState('')
  const { nodes, edges, cycles } = graph
  // A destination no longer present in the menu must not remain active.
  useEffect(() => {
    if (
      end &&
      (selected === end ||
        !nodes.some((n) => n.id === end && (mode !== 'files' || external || n.type !== 'package')))
    )
      setEnd('')
  }, [end, selected, nodes, mode, external])
  const { elements, count, noPath } = useMemo(() => {
    const choices = nodes.filter(
      (n) =>
        mode === 'all' ||
        (mode === 'files'
          ? n.type === 'file' || (external && n.type === 'package')
          : !['file', 'package'].includes(n.type)),
    )
    const allowed = choices.filter(
      (n) => (!type || n.type === type) && !hidden.some((dir) => n.file?.startsWith(dir + '/')),
    )
    const relations = edges.filter((e) => !edge || e.kind === edge)
    const { forward, reverse } = adjacency(
      allowed.map((n) => n.id),
      relations,
    )
    const reachable = bfs(forward, selected)
    const path = pathTo(reachable, end),
      pathOrder = new Map(path.map((id, index) => [id, index])),
      loop = new Set(cycles.flat())
    const near = new Set([...reachable.distance.keys(), ...bfs(reverse, selected).distance.keys()])
    const ordered = new Set([...path, ...near, ...(show === 'near' ? [] : forward.keys())])
    const shown = new Set([...ordered].slice(0, preview ? 25 : 90))
    const items = allowed
      .filter((n) => shown.has(n.id))
      .map((n) => {
        const distance = reachable.distance.get(n.id)
        let state = impact?.[n.id]
        if (!impact) {
          if (show === 'cycle' && loop.has(n.id)) state = 'cycle'
          if (show === 'reach' && distance) state = distance === 1 ? 'direct' : 'indirect'
          if (pathOrder.has(n.id)) state = 'path'
        }
        if (selected === n.id) state = 'selected'
        return {
          data: {
            id: n.id,
            label: n.name,
            color: palette[state || n.type],
            opacity:
              (impact || show === 'reach' || show === 'cycle' || path.length) &&
              !state &&
              selected !== n.id
                ? 0.36
                : 1,
          },
        }
      })
    for (const e of relations)
      if (shown.has(e.from) && shown.has(e.to)) {
        const mark = pathOrder.has(e.from) && path[pathOrder.get(e.from) + 1] === e.to
        items.push({
          data: {
            source: e.from,
            target: e.to,
            color: mark ? palette.path : '#526976',
            weight: mark ? 3 : 1.4,
          },
        })
      }
    return { elements: items, count: shown.size, noPath: !!end && !path.length }
  }, [graph, mode, external, type, edge, selected, show, end, impact, hidden, preview])
  useEffect(() => {
    const instance = cytoscape({
      container: canvas.current,
      elements,
      layout:
        canvas.current.clientWidth < 450 && count <= 24
          ? { name: 'grid', cols: 2, padding: 16, spacingFactor: 1.03 }
          : layout,
      style: [
        {
          selector: 'node',
          style: {
            shape: 'round-rectangle',
            width: 116,
            height: 36,
            'background-color': '#13212b',
            'border-width': 1.3,
            'border-color': 'data(color)',
            color: 'data(color)',
            opacity: 'data(opacity)',
            label: 'data(label)',
            'font-size': 14,
            'font-family': 'Consolas, monospace',
            'text-valign': 'center',
            'text-wrap': 'ellipsis',
            'text-max-width': '106px',
          },
        },
        {
          selector: 'edge',
          style: {
            width: 'data(weight)',
            'line-color': 'data(color)',
            'target-arrow-color': 'data(color)',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
          },
        },
      ],
    })
    cy.current = instance
    instance.on('tap', 'node', (e) => {
      if (pick.current) pick.current(e.target.id())
      else if (!impact) focusNode(e.target.id())
    })
    if (impact && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const node of instance.nodes()) {
        const state = impact[node.id()]
        if (state)
          node
            .style('opacity', 0.15)
            .delay(state === 'direct' ? 80 : 360)
            .animate({ style: { opacity: 1 }, duration: 260 })
      }
    }
    const observer = new ResizeObserver(() => {
      if (instance.destroyed()) return
      instance.resize()
      instance.fit(undefined, 26)
    })
    observer.observe(canvas.current)
    return () => {
      observer.disconnect()
      instance.destroy()
      cy.current = null
    }
  }, [elements])
  function download() {
    const a = document.createElement('a')
    a.download = 'repodna.png'
    a.href = cy.current.png({ bg: '#0e151b', scale: 2 })
    a.click()
  }
  return (
    <div className={'graph ' + (preview ? 'preview' : '')} ref={box}>
      {!preview && (
        <div className="tools">
          {mode === 'files' && (
            <label>
              <input
                type="checkbox"
                checked={external}
                onChange={(e) => {
                  setExternal(e.target.checked)
                  if (!e.target.checked && type === 'package') setType('')
                }}
              />{' '}
              Packages
            </label>
          )}
          <select
            aria-label="Node type"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              if (e.target.value === 'package') setExternal(true)
            }}
          >
            <option value="">All nodes</option>
            {[...new Set(nodes.map((n) => n.type))]
              .filter(
                (t) => mode === 'all' || (mode === 'files') === ['file', 'package'].includes(t),
              )
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
          <select aria-label="Edge type" value={edge} onChange={(e) => setEdge(e.target.value)}>
            <option value="">All edges</option>
            {[...new Set(edges.map((n) => n.kind))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          {!impact && (
            <>
              <select aria-label="Highlight" value={show} onChange={(e) => setShow(e.target.value)}>
                <option value="all">Explore</option>
                <option value="reach">Dependencies</option>
                <option value="cycle">Cycles</option>
                <option value="near">Neighborhood</option>
              </select>
              {selected && (
                <select
                  aria-label="Shortest path"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                >
                  <option value="">Path to…</option>
                  {nodes
                    .filter(
                      (n) =>
                        n.id !== selected &&
                        (mode === 'all' ||
                          (mode === 'files'
                            ? n.type === 'file' || (external && n.type === 'package')
                            : !['file', 'package'].includes(n.type))),
                    )
                    .map((n) => (
                      <option value={n.id} key={n.id}>
                        {n.type === 'file' ? n.id : n.file ? n.name + ' · ' + n.file : n.name}
                      </option>
                    ))}
                </select>
              )}
            </>
          )}
        </div>
      )}
      <div className="surface">
        <div className="canvas" ref={canvas} />
        {!count && <p className="absolute top-6 left-6">No matching nodes</p>}
        {!preview && (
          <div className="zoom">
            {[
              [ZoomIn, 'Zoom in', () => cy.current.zoom(cy.current.zoom() * 1.25)],
              [ZoomOut, 'Zoom out', () => cy.current.zoom(cy.current.zoom() / 1.25)],
              [Focus, 'Fit', () => cy.current.fit(undefined, 24)],
              [
                RotateCcw,
                'Reset layout',
                () => cy.current.layout(cy.current.options().layout).run(),
              ],
              [
                Maximize,
                'Full screen',
                () =>
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : box.current.requestFullscreen(),
              ],
              [Download, 'Export PNG', download],
            ].map(([Icon, label, onClick]) => (
              <button key={label} title={label} aria-label={label} onClick={onClick}>
                <Icon />
              </button>
            ))}
          </div>
        )}
      </div>
      {!preview && (
        <div className="legend">
          {count} shown · max 90 {noPath ? ' · No path' : ''}
          {Object.entries(palette)
            .filter(([name]) =>
              [
                'selected',
                ...(impact
                  ? ['direct', 'indirect', 'uncertain']
                  : show === 'cycle'
                    ? ['cycle']
                    : show === 'reach'
                      ? ['direct', 'indirect']
                      : mode === 'files'
                        ? ['file', 'package']
                        : ['function', 'component', 'class', 'method']),
              ].includes(name),
            )
            .map(([k, v]) => (
              <span key={k} style={{ color: v }}>
                ● {k}
              </span>
            ))}
        </div>
      )}
    </div>
  )
}
