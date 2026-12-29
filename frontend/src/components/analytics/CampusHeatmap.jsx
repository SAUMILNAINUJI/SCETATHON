import { useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Modal from '../ui/Modal.jsx'
import { api } from '../../lib/api.js'

function scoreColor(score) {
  if (score == null) return { fill: '#F1F5F9', stroke: '#CBD5E1', text: '#475569', label: 'No data' }
  if (score >= 80) return { fill: '#ECFDF5', stroke: '#6EE7B7', text: '#065F46', label: 'Good (80+)' }
  if (score >= 50) return { fill: '#FFFBEB', stroke: '#FCD34D', text: '#92400E', label: 'Fair (50–79)' }
  return { fill: '#FEF2F2', stroke: '#FCA5A5', text: '#991B1B', label: 'Needs attention (<50)' }
}

export default function CampusHeatmap() {
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [showFormula, setShowFormula] = useState(false)

  useEffect(() => {
    let active = true
    api.get('/analytics')
      .then(({ data }) => {
        if (!active) return
        const items = (data?.analytics?.heatmap || []).filter((item) => item.type === 'block')
        setBlocks(items)
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const cols = 3
  const tileW = 200
  const tileH = 110
  const gap = 18
  const rows = Math.max(1, Math.ceil(blocks.length / cols))
  const svgW = (cols * tileW) + ((cols + 1) * gap)
  const svgH = (rows * tileH) + ((rows + 1) * gap)

  return (
    <Card className="heatmap-card card-fade-up">
      <div className="panel-heading">
        <div>
          <h2>Block heatmap</h2>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowFormula(true)}>
          <Info size={15} /> Score formula
        </Button>
      </div>

      <div className="heatmap-legend" aria-label="Heatmap legend">
        <span><i style={{ background: '#059669' }} /> 80+ Good</span>
        <span><i style={{ background: '#D97706' }} /> 50–79 Fair</span>
        <span><i style={{ background: '#DC2626' }} /> &lt;50 Needs attention</span>
        <span><i style={{ background: '#CBD5E1' }} /> No data</span>
      </div>

      {loading ? (
        <div className="table-state" role="status">Loading campus heatmap…</div>
      ) : blocks.length === 0 ? (
        <div className="table-state">No campus blocks available yet.</div>
      ) : (
        <div className="heatmap-svg-wrap">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="heatmap-svg"
            role="img"
            aria-label="Campus block hygiene heatmap"
          >
            {blocks.map((block, index) => {
              const col = index % cols
              const row = Math.floor(index / cols)
              const x = gap + col * (tileW + gap)
              const y = gap + row * (tileH + gap)
              const style = scoreColor(block.hygieneScore)
              return (
                <g
                  key={block._id || block.resourceId || index}
                  className="heatmap-block-group"
                  tabIndex={0}
                  role="button"
                  aria-label={`${block.name}: ${block.hygieneScore ?? 'No data'}`}
                  onClick={() => setSelected(block)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelected(block)
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={tileW}
                    height={tileH}
                    rx={10}
                    fill={style.fill}
                    stroke={style.stroke}
                    strokeWidth={1.5}
                  />
                  <text
                    x={x + tileW / 2}
                    y={y + 44}
                    textAnchor="middle"
                    fill={style.text}
                    fontSize="14"
                    fontWeight="700"
                    fontFamily="Poppins, sans-serif"
                  >
                    {block.name.length > 20 ? `${block.name.slice(0, 18)}…` : block.name}
                  </text>
                  <text
                    x={x + tileW / 2}
                    y={y + 78}
                    textAnchor="middle"
                    fill={style.text}
                    fontSize="24"
                    fontWeight="700"
                    fontFamily="Poppins, sans-serif"
                  >
                    {block.hygieneScore == null ? '—' : `${block.hygieneScore}`}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name || 'Block details'}>
        {selected && (
          <div className="heatmap-detail-grid">
            <div><span>Hygiene score</span><b>{selected.hygieneScore == null ? 'No data' : `${selected.hygieneScore} / 100`}</b></div>
            <div><span>Rooms / places</span><b>{selected.leafResourceCount ?? '—'}</b></div>
            <div><span>Completed cleanings</span><b>{selected.completedCleaning ?? 0}</b></div>
            <div><span>Pending cleanings</span><b>{selected.pendingCleaning ?? 0}</b></div>
            <div><span>Open complaints</span><b>{selected.openComplaints ?? 0}</b></div>
          </div>
        )}
      </Modal>

      <Modal open={showFormula} onClose={() => setShowFormula(false)} title="How scores are calculated">
        <div className="formula-modal-body">
          <h3>Block hygiene score</h3>
          <p><strong>40%</strong> on-time cleaning + <strong>30%</strong> average verified rating + <strong>30%</strong> complaint score (<code>100 − 20</code> per open complaint, minimum <code>0</code>).</p>
          <h3>Worker &amp; contractor score</h3>
          <p><strong>50%</strong> on-time completion + <strong>30%</strong> first-time approval + <strong>20%</strong> average rating.</p>
          <p className="formula-note">Blocks without scheduled tasks or verified ratings show grey (no data) instead of zero.</p>
        </div>
      </Modal>
    </Card>
  )
}
