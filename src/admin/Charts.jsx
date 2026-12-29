import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Empty } from './ui'

export const C = { forest: '#102F26', gold: '#C5A15B', sage: '#8FAE88', line: '#E6E0D5' }
const axis = { tick: { fontSize: 11, fill: '#5b6b62' }, axisLine: false, tickLine: false }
const tip = { contentStyle: { borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12 } }
const hasData = (rows, keys) => rows?.some((r) => keys.some((k) => Number(r[k]) > 0))

function Frame({ title, children, data, keys = ['value'] }) {
  return <Card title={title}><div className="h-60">{hasData(data, keys) ? <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer> : <Empty>No data yet.</Empty>}</div></Card>
}

export const RevenueChart = ({ data, title = 'Revenue (paid, last 12 months)', fmt = (v) => `₱${Number(v).toLocaleString()}` }) => (
  <Frame title={title} data={data}>
    <AreaChart data={data}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis {...axis} width={48} /><Tooltip {...tip} formatter={(v) => fmt(v)} />
      <Area dataKey="value" stroke={C.forest} fill={C.sage} fillOpacity={0.35} strokeWidth={2} /></AreaChart>
  </Frame>
)
export const BarSeries = ({ data, title, color = C.forest }) => (
  <Frame title={title} data={data}>
    <BarChart data={data}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis {...axis} width={32} allowDecimals={false} /><Tooltip {...tip} /><Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} /></BarChart>
  </Frame>
)
export const LineSeries = ({ data, title }) => (
  <Frame title={title} data={data}>
    <LineChart data={data}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis {...axis} width={32} allowDecimals={false} /><Tooltip {...tip} /><Line dataKey="value" stroke={C.gold} strokeWidth={2.5} dot={false} /></LineChart>
  </Frame>
)
export const TrialChart = ({ data }) => (
  <Frame title="Trial conversion" data={data} keys={['trials', 'converted']}>
    <BarChart data={data}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis {...axis} width={32} allowDecimals={false} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar dataKey="trials" name="Trials started" fill={C.sage} radius={[4, 4, 0, 0]} /><Bar dataKey="converted" name="Converted to paid" fill={C.forest} radius={[4, 4, 0, 0]} /></BarChart>
  </Frame>
)
export const PlanPie = ({ data }) => {
  const colors = [C.forest, C.gold, C.sage, '#6b7f74']
  return (
    <Frame title="Plan distribution" data={data}>
      <PieChart><Pie data={data} dataKey="value" nameKey="plan" innerRadius={50} outerRadius={85} paddingAngle={2}>{data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}</Pie><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart>
    </Frame>
  )
}

/** A bare area chart (no card around it), for the dashboard. */
export const AreaTrend = ({ data, fmt = (v) => `₱${Number(v).toLocaleString()}`, height = 260 }) => (
  hasData(data, ['value'])
    ? <div style={{ height }}><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><CartesianGrid stroke={C.line} vertical={false} strokeDasharray="3 4" /><XAxis dataKey="month" {...axis} /><YAxis {...axis} width={48} /><Tooltip {...tip} formatter={(v) => fmt(v)} />
        <Area dataKey="value" stroke={C.forest} fill={C.sage} fillOpacity={0.3} strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
    : <div style={{ height }}><Empty>No data yet.</Empty></div>
)

/** A tiny trend line under a KPI number. */
export const Spark = ({ data, color = C.forest }) => (
  hasData(data, ['value'])
    ? <div className="h-10 w-full" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}><Area dataKey="value" stroke={color} fill={color} fillOpacity={0.12} strokeWidth={1.8} dot={false} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
    : <div className="h-10" />
)
