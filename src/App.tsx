/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
  ScatterChart,
  Scatter,
  Cell,
} from 'recharts';
import { 
  ArrowUpDown, 
  Table as TableIcon, 
  TrendingUp, 
  Info,
  Database,
  LineChart as LineChartIcon,
  Activity,
  BarChart3,
  Sigma,
  CheckCircle2,
  LayoutDashboard,
  Percent
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { motion, AnimatePresence } from 'motion/react';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---

interface DataPoint {
  year: number;
  tdpa: number;
  interannualRate?: number;
  filteredRate?: number;
}

interface RegressionResult {
  name: string;
  equation: string;
  r2: number;
  growthRate: number;
  cte1: number;
  cte2: number;
  predict: (x: number) => number;
  tdpa0: number;
  tdpai: number;
}

type Section = 'dashboard' | 'datos' | 'lineal' | 'exponencial' | 'logaritmica' | 'geometrica' | 'cagr' | 'resumen' | 'resultados';

// --- Math Utilities ---

const linearRegression = (data: { x: number; y: number }[]) => {
  const n = data.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (const p of data) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumX2 += p.x * p.x;
  }
  const m = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const b = (sumY - m * sumX) / n;

  const yMean = sumY / n;
  let ssRes = 0, ssTot = 0;
  for (const p of data) {
    const f = m * p.x + b;
    ssRes += Math.pow(p.y - f, 2);
    ssTot += Math.pow(p.y - yMean, 2);
  }
  const r2 = 1 - (ssRes / ssTot);

  return { m, b, r2 };
};

const exponentialRegression = (data: { x: number; y: number }[]) => {
  const logData = data.map(p => ({ x: p.x, y: Math.log(p.y) }));
  const { m: b, b: lnA, r2 } = linearRegression(logData);
  const a = Math.exp(lnA);
  return { a, b, r2 };
};

const logarithmicRegression = (data: { x: number; y: number }[]) => {
  const logData = data.map(p => ({ x: Math.log(p.x), y: p.y }));
  const { m: a, b, r2 } = linearRegression(logData);
  return { a, b, r2 };
};

// --- Components ---

export default function App() {
  const [activeSection, setActiveSection] = useState<Section>('dashboard');
  const [inputText, setInputText] = useState<string>(
    "5782\n5711\n5815\n5876\n6155\n6035\n6199\n6406\n6316\n6217\n5215\n6125\n6653\n6008\n6563"
  );
  const [baseYear, setBaseYear] = useState<number>(2010);
  const [tcMax, setTcMax] = useState<number>(7);
  const [isInputReversed, setIsInputReversed] = useState<boolean>(false);

  const rawData = useMemo(() => {
    const lines = inputText.trim().split(/\s+/);
    const volumes = lines
      .map(v => parseFloat(v.replace(/,/g, '')))
      .filter(v => !isNaN(v));

    if (volumes.length === 0) return [];
    const chronologicalVolumes = isInputReversed ? [...volumes].reverse() : volumes;

    return chronologicalVolumes.map((v, i) => ({
      year: baseYear + i,
      tdpa: v
    }));
  }, [inputText, baseYear, isInputReversed]);

  const processedData = useMemo(() => {
    if (rawData.length < 2) return rawData.map(d => ({ ...d }));

    const results: DataPoint[] = [];
    for (let i = 0; i < rawData.length; i++) {
      const current = rawData[i];
      let interRate: number | undefined;
      let filteredRate: number | undefined;

      if (i > 0) {
        const prev = rawData[i - 1];
        interRate = (current.tdpa / prev.tdpa - 1) * 100;
        filteredRate = (interRate > 1.0 && interRate <= tcMax) ? interRate : 1.0;
      }

      results.push({
        ...current,
        interannualRate: interRate,
        filteredRate: filteredRate
      });
    }
    return results;
  }, [rawData, tcMax]);

  const { tf, n_filtered } = useMemo(() => {
    const ratesThatPassed = processedData
      .map(d => d.interannualRate)
      .filter((r): r is number => r !== undefined && r > 1.0 && r <= tcMax);
    
    if (ratesThatPassed.length === 0) return { tf: 0, n_filtered: 0 };

    const n = ratesThatPassed.length;
    const product = ratesThatPassed.reduce((acc, val) => acc * val, 1);
    return { 
      tf: Math.pow(product, 1 / n),
      n_filtered: n
    };
  }, [processedData, tcMax]);

  const regressionModels = useMemo((): RegressionResult[] => {
    if (rawData.length < 2) return [];

    const n = rawData.length;
    const firstYear = rawData[0].year;
    const lastYear = rawData[n - 1].year;

    // Usamos años de calendario reales directamente para que coincidan al 100% con Excel
    const regData = rawData.map(p => ({ x: p.year, y: p.tdpa }));

    const lin = linearRegression(regData);
    const linPredict = (year: number) => lin.m * year + lin.b;
    const linGrowth = (Math.pow(linPredict(lastYear) / linPredict(firstYear), 1 / (lastYear - firstYear)) - 1) * 100;
    
    const exp = exponentialRegression(regData);
    const expPredict = (year: number) => exp.a * Math.exp(exp.b * year);
    const expGrowth = (Math.exp(exp.b) - 1) * 100;

    const log = logarithmicRegression(regData);
    const logPredict = (year: number) => log.a * Math.log(year) + log.b;
    const logGrowth = (Math.pow(logPredict(lastYear) / logPredict(firstYear), 1 / (lastYear - firstYear)) - 1) * 100;

    return [
      {
        name: "Mínimos Cuadrados (Lineal)",
        equation: `y = ${lin.m.toFixed(3)}x ${lin.b >= 0 ? '+' : ''}${lin.b.toFixed(2)}`,
        r2: lin.r2,
        growthRate: linGrowth,
        cte1: lin.m,
        cte2: lin.b,
        predict: linPredict,
        tdpa0: linPredict(firstYear),
        tdpai: linPredict(lastYear)
      },
      {
        name: "Exponencial",
        equation: `y = ${exp.a.toFixed(4)}e^(${exp.b.toFixed(4)}x)`,
        r2: exp.r2,
        growthRate: expGrowth,
        cte1: exp.a,
        cte2: exp.b,
        predict: expPredict,
        tdpa0: expPredict(firstYear),
        tdpai: expPredict(lastYear)
      },
      {
        name: "Logarítmica",
        equation: `y = ${log.a.toFixed(2)}ln(x) ${log.b >= 0 ? '+' : ''}${log.b.toFixed(2)}`,
        r2: log.r2,
        growthRate: logGrowth,
        cte1: log.a,
        cte2: log.b,
        predict: logPredict,
        tdpa0: logPredict(firstYear),
        tdpai: logPredict(lastYear)
      }
    ];
  }, [rawData]);

  const bestModel = useMemo(() => {
    if (regressionModels.length === 0) return null;
    return [...regressionModels].sort((a, b) => b.r2 - a.r2)[0];
  }, [regressionModels]);

  const cagrResult = useMemo(() => {
    if (rawData.length < 2) {
      return { rate: 0, v_final: 0, v_inicial: 0, n: 0, firstYear: 0, lastYear: 0 };
    }
    const firstPoint = rawData[0];
    const lastPoint = rawData[rawData.length - 1];
    const n = lastPoint.year - firstPoint.year;
    const rate = (Math.pow(lastPoint.tdpa / firstPoint.tdpa, 1 / n) - 1) * 100;
    return {
      rate,
      v_final: lastPoint.tdpa,
      v_inicial: firstPoint.tdpa,
      firstYear: firstPoint.year,
      lastYear: lastPoint.year,
      n
    };
  }, [rawData]);

  const decisionResult = useMemo(() => {
    if (regressionModels.length === 0) {
      return {
        method: 'N/A',
        rate: 0,
        reason: 'No hay suficientes datos para el cálculo.'
      };
    }

    const r_lineal = regressionModels.find(m => m.name.includes('Lineal'))?.growthRate ?? 0;
    const r_exponencial = regressionModels.find(m => m.name === 'Exponencial')?.growthRate ?? 0;
    const r_logaritmica = regressionModels.find(m => m.name === 'Logarítmica')?.growthRate ?? 0;
    const cagrRate = cagrResult.rate;

    const hasGoodRegression = bestModel && bestModel.r2 > 0.85;

    if (hasGoodRegression && bestModel) {
      return {
        method: bestModel.name,
        rate: bestModel.growthRate,
        reason: `El modelo de regresión ${bestModel.name} presenta un coeficiente R² alto (${bestModel.r2.toFixed(4)} > 0.85), por lo que se selecciona para el diseño.`
      };
    }

    // Ninguna regresión supera R² de 0.85. Evaluamos la condición del CAGR.
    // Condición: CAGR mayor que las tres primeras tasas (regresiones) y menor que la media geométrica (tf), y positiva (no negativa)
    const isCagrGreaterFirstThree = cagrRate > r_lineal && cagrRate > r_exponencial && cagrRate > r_logaritmica;
    const isCagrLessGeom = cagrRate < tf;
    const isCagrPositive = cagrRate >= 0;

    if (isCagrGreaterFirstThree && isCagrLessGeom && isCagrPositive) {
      return {
        method: 'CAGR',
        rate: cagrRate,
        reason: `Ninguna regresión supera R² de 0.85. Dado que la tasa CAGR (${cagrRate.toFixed(2)}%) es mayor que las tres de regresión (Mínimos Cuadrados (Lineal): ${r_lineal.toFixed(2)}%, Exponencial: ${r_exponencial.toFixed(2)}%, Logarítmica: ${r_logaritmica.toFixed(2)}%) y menor que la media geométrica (${tf.toFixed(2)}%), se selecciona la tasa CAGR.`
      };
    } else {
      let detail = '';
      if (cagrRate < 0) {
        detail = `la tasa CAGR es negativa (${cagrRate.toFixed(2)}%)`;
      } else if (cagrRate >= tf) {
        detail = `la tasa CAGR (${cagrRate.toFixed(2)}%) es mayor o igual a la media geométrica (${tf.toFixed(2)}%) [mucho mayor]`;
      } else {
        detail = `la tasa CAGR (${cagrRate.toFixed(2)}%) no supera a las tres tasas de regresión`;
      }
      return {
        method: 'Media Geométrica',
        rate: tf,
        reason: `Ninguna regresión supera R² de 0.85. Dado que ${detail}, se selecciona la Media Geométrica (Tf).`
      };
    }
  }, [bestModel, regressionModels, cagrResult.rate, tf]);

  const finalGrowthRate = useMemo(() => {
    return decisionResult.rate;
  }, [decisionResult]);

  const navItems = [
    { id: 'datos', label: 'Datos', icon: Database, color: 'text-blue-500' },
    { id: 'lineal', label: 'Mínimos Cuadrados (Lineal)', icon: LineChartIcon, color: 'text-emerald-500' },
    { id: 'exponencial', label: 'Exponencial', icon: Activity, color: 'text-orange-500' },
    { id: 'logaritmica', label: 'Logarítmica', icon: BarChart3, color: 'text-purple-500' },
    { id: 'geometrica', label: 'Media Geométrica', icon: Sigma, color: 'text-cyan-500' },
    { id: 'cagr', label: 'CAGR (Anual Compuesto)', icon: Percent, color: 'text-amber-500' },
    { id: 'resumen', label: 'Resumen', icon: TableIcon, color: 'text-violet-500' },
    { id: 'resultados', label: 'Resultados', icon: CheckCircle2, color: 'text-rose-500' },
  ];

  const renderContent = () => {
    switch (activeSection) {
      case 'dashboard':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 p-2 md:p-4">
            {navItems.map((item) => (
              <motion.button
                key={item.id}
                whileHover={{ scale: 1.02, y: -5 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveSection(item.id as Section)}
                className="bg-white p-6 md:p-8 rounded-[24px] md:rounded-3xl shadow-sm border border-black/5 flex flex-col items-center justify-center gap-3 md:gap-4 transition-all hover:shadow-md group"
              >
                <div className={cn("p-4 md:p-6 rounded-2xl bg-[#F5F2ED] group-hover:bg-white transition-colors", item.color)}>
                  <item.icon className="w-12 h-12 md:w-16 md:h-16" />
                </div>
                <span className="font-serif text-2xl md:text-3xl italic text-[#5A5A40]">
                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="sm:hidden">
                    {item.label === 'Exponencial' ? 'Exp.' : 
                     item.label === 'Logarítmica' ? 'Log.' : 
                     item.label}
                  </span>
                </span>
              </motion.button>
            ))}
          </div>
        );

      case 'datos':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              {/* Configuration Card */}
              <div className="bg-white rounded-3xl shadow-sm border border-black/5 p-6">
                <h2 className="font-serif text-2xl italic text-[#5A5A40] mb-4">Configuración</h2>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs uppercase font-bold tracking-wider text-[#8E9299]">Año Base</label>
                    <input 
                      type="number" 
                      value={baseYear} 
                      onChange={(e) => setBaseYear(parseInt(e.target.value) || 0)}
                      className="w-full px-4 py-3 bg-[#F5F2ED]/50 rounded-xl font-mono text-lg focus:ring-4 focus:ring-[#5A5A40]/20 focus:outline-none border border-transparent focus:border-[#5A5A40]/20"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs uppercase font-bold tracking-wider text-[#8E9299]">TC Máx (%)</label>
                    <input 
                      type="number" 
                      step="0.1"
                      value={tcMax} 
                      onChange={(e) => setTcMax(parseFloat(e.target.value) || 0)}
                      className="w-full px-4 py-3 bg-[#F5F2ED]/50 rounded-xl font-mono text-lg focus:ring-4 focus:ring-[#5A5A40]/20 focus:outline-none border border-transparent focus:border-[#5A5A40]/20"
                    />
                  </div>
                </div>
              </div>

              {/* Input Card */}
              <div className="bg-white rounded-3xl shadow-sm border border-black/5 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-serif text-2xl italic text-[#5A5A40]">Ingreso de Volúmenes</h2>
                  <button 
                    onClick={() => setIsInputReversed(!isInputReversed)}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-full transition-all text-sm uppercase font-bold tracking-wider",
                      isInputReversed ? "bg-[#F27D26] text-white" : "bg-[#F5F2ED] text-[#5A5A40] hover:bg-[#E4E3E0]"
                    )}
                  >
                    <ArrowUpDown className="w-4 h-4" />
                    {isInputReversed ? "Reciente → Antiguo" : "Antiguo → Reciente"}
                  </button>
                </div>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ingrese solo los valores de TDPA..."
                  className="w-full h-64 p-4 bg-[#F5F2ED]/50 rounded-xl font-mono text-lg focus:ring-4 focus:ring-[#5A5A40]/20 focus:outline-none border border-transparent focus:border-[#5A5A40]/20 resize-none"
                />
              </div>
            </div>
            <div className="lg:col-span-7 bg-white rounded-3xl shadow-sm border border-black/5 p-6 overflow-hidden">
              <h2 className="font-serif text-2xl italic text-[#5A5A40] mb-4">Tabla de Datos</h2>
              <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
                <table className="w-full text-left text-sm min-w-[300px]">
                  <thead className="sticky top-0 bg-white z-10">
                    <tr className="border-b border-black/5 text-xs uppercase tracking-wider text-[#8E9299]">
                      <th className="pb-2 font-bold">Año</th>
                      <th className="pb-2 font-bold">TDPA</th>
                      <th className="pb-2 font-bold">Tasa %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {processedData.map((row, i) => (
                      <tr key={i} className="group hover:bg-[#F5F2ED]/30 transition-colors">
                        <td className="py-2 font-serif text-[#5A5A40]">{row.year}</td>
                        <td className="py-2 font-mono">{row.tdpa.toLocaleString('en-US')}</td>
                        <td className={cn(
                          "py-2 font-mono text-xs font-bold",
                          row.interannualRate !== undefined && row.interannualRate < 0 ? "text-red-500" : "text-emerald-600"
                        )}>
                          {row.interannualRate !== undefined ? `${row.interannualRate.toFixed(1)}%` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      case 'lineal':
      case 'exponencial':
      case 'logaritmica':
        const model = regressionModels.find(m => {
          const normalizedName = m.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          return normalizedName === activeSection || (activeSection === 'lineal' && normalizedName.includes('lineal'));
        }) || regressionModels[0];
        return (
          <div className="space-y-8">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-2xl md:text-3.5xl italic text-[#5A5A40]">
                  <span className="hidden sm:inline">Modelo {model.name}</span>
                  <span className="sm:hidden">
                    {model.name === 'Exponencial' ? 'Modelo Exp.' : 
                     model.name === 'Logarítmica' ? 'Modelo Log.' : 
                     model.name.includes('Lineal') ? 'Mínimos Cuadrados' :
                     `Modelo ${model.name}`}
                  </span>
                </h2>
                <div className="flex flex-col items-end">
                  <span className="text-xs uppercase font-bold tracking-widest text-[#8E9299]">Ecuación</span>
                  <span className="text-xl font-mono text-[#5A5A40]">{model.equation}</span>
                </div>
              </div>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                    <XAxis type="number" dataKey="x" name="Año" domain={['dataMin - 1', 'dataMax + 1']} tick={{ fontSize: 13, fontFamily: 'JetBrains Mono' }} />
                    <YAxis type="number" dataKey="y" name="TDPA" domain={['dataMin - 100', 'auto']} tick={{ fontSize: 13, fontFamily: 'JetBrains Mono' }} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} wrapperStyle={{ fontFamily: 'JetBrains Mono' }} formatter={(value: any, name: any) => [typeof value === 'number' ? value.toLocaleString('en-US', { maximumFractionDigits: 1 }) : value, name]} />
                    <Scatter 
                     name="Datos" 
                     data={rawData.map(p => ({ x: p.year, y: p.tdpa }))} 
                     fill="#8E9299" 
                    />
                    <Scatter 
                     name="Tendencia" 
                     data={model.name.includes('Lineal') ? [
                       { x: rawData[0].year, y: model.predict(rawData[0].year) },
                       { x: rawData[rawData.length-1].year, y: model.predict(rawData[rawData.length-1].year) }
                     ] : Array.from({ length: 50 }, (_, i) => {
                       const year = rawData[0].year + (i / 49) * (rawData[rawData.length-1].year - rawData[0].year);
                       return { x: year, y: model.predict(year) };
                     })} 
                     line={{ stroke: '#5A5A40', strokeWidth: 4 }} 
                     shape={() => null}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-black/5 flex flex-col items-center">
                <span className="text-xs uppercase font-bold text-[#8E9299] mb-2">Coeficiente R²</span>
                <span className={cn("text-3xl font-mono font-bold", model.r2 > 0.85 ? "text-emerald-600" : "text-red-500")}>
                  {model.r2.toFixed(4)}
                </span>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-black/5 flex flex-col items-center text-center">
                <span className="text-xs uppercase font-bold text-[#8E9299] mb-2">Fórmula de Tasa (i)</span>
                <div className="text-base font-mono text-[#5A5A40] mb-2">
                  {model.name === 'Exponencial' ? (
                    <span>i = (e<sup>b</sup> - 1) × 100</span>
                  ) : (
                    <span>i = [(y<sub>n</sub> / y<sub>0</sub>)<sup>1/(n-1)</sup> - 1] × 100</span>
                  )}
                </div>
                <span className="text-3xl font-serif text-[#5A5A40]">{model.growthRate.toFixed(1)}%</span>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-black/5 flex flex-col items-center">
                <span className="text-xs uppercase font-bold text-[#8E9299] mb-2">Estado</span>
                <span className="text-sm font-bold uppercase tracking-widest text-center">
                  {model.r2 > 0.85 ? "Ajuste Representativo" : "Ajuste Pobre"}
                </span>
              </div>
            </div>
          </div>
        );

      case 'geometrica':
        return (
          <div className="space-y-8">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
              <h2 className="font-serif text-2xl italic text-[#5A5A40] mb-6 text-center">Cálculo de Media Geométrica (Tf)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
                <div className="space-y-12">
                  <div className="p-6 bg-[#F5F2ED] rounded-2xl border border-[#5A5A40]/10">
                    <h3 className="text-sm uppercase font-bold tracking-widest text-[#8E9299] mb-4">Criterios y Fórmula</h3>
                    <div className="mb-4 p-3 bg-white/50 rounded-lg border border-black/5 text-center">
                      <span className="text-lg font-mono text-[#5A5A40]">T<sub>f</sub> = (i<sub>1</sub> × i<sub>2</sub> × ... × i<sub>n</sub>)<sup>1/n</sup></span>
                    </div>
                    <ul className="space-y-3 text-sm">
                      <li className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Tasas mayores a 1.0%</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Tasas menores o iguales a {tcMax}%</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                        <span>Tasas negativas o excesivas se descartan</span>
                      </li>
                    </ul>
                  </div>
                  <div className="flex justify-between items-center p-6 bg-white rounded-2xl border border-black/5">
                    <div className="flex flex-col">
                      <span className="text-xs uppercase font-bold text-[#8E9299]">Tasas Válidas (n)</span>
                      <span className="text-4xl font-serif text-[#5A5A40]">{n_filtered}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-xs uppercase font-bold text-[#8E9299]">Media Geométrica (Tf)</span>
                      <span className="text-4xl font-serif text-[#F27D26]">{tf.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/5 text-xs uppercase tracking-wider text-[#8E9299]">
                        <th className="pb-2 font-bold">Año</th>
                        <th className="pb-2 font-bold">Tasa Real</th>
                        <th className="pb-2 font-bold">Filtro TC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {processedData.filter(d => d.interannualRate !== undefined).map((row, i) => (
                        <tr key={i}>
                          <td className="py-2 font-serif text-[#5A5A40]">{row.year}</td>
                          <td className="py-2 font-mono text-xs">{row.interannualRate?.toFixed(1)}%</td>
                          <td className={cn(
                            "py-2 font-mono text-xs font-bold",
                            row.filteredRate && row.filteredRate > 1.0 ? "text-emerald-600" : "text-[#8E9299]"
                          )}>
                            {row.filteredRate?.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        );

      case 'cagr':
        return (
          <div className="space-y-8">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-serif text-2xl md:text-3.5xl italic text-[#5A5A40]">
                    Tasa de Crecimiento Anual Compuesto (CAGR)
                  </h2>
                  <p className="text-xs text-[#8E9299] mt-1 font-mono">Compound Annual Growth Rate</p>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className="text-xs uppercase font-bold tracking-widest text-[#8E9299]">Tasa CAGR</span>
                  <span className="text-3xl font-mono font-bold text-[#F27D26]">{cagrResult.rate.toFixed(2)}%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left explanation card */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="p-6 bg-[#F5F2ED] rounded-2xl border border-[#5A5A40]/10 space-y-4">
                    <h3 className="text-sm uppercase font-bold tracking-widest text-[#8E9299]">Definición</h3>
                    <p className="text-xs text-[#5A5A40] leading-relaxed">
                      <strong>CAGR</strong> son las siglas de <em>Compound Annual Growth Rate</em> (Tasa de Crecimiento Anual Compuesto).
                    </p>
                    <p className="text-xs text-[#5A5A40] leading-relaxed">
                      Es la tasa constante que, aplicada año tras año de forma <strong>compuesta</strong> (como el interés compuesto), llevaría el valor inicial hasta el valor final en el número de años transcurridos — sin importar los altibajos intermedios.
                    </p>
                  </div>

                  <div className="p-6 bg-white rounded-2xl border border-black/5 space-y-4 text-center">
                    <h3 className="text-sm uppercase font-bold tracking-widest text-[#8E9299] text-left">Fórmula</h3>
                    <div className="py-4 px-2 bg-[#F5F2ED]/50 rounded-xl border border-black/5 flex items-center justify-center font-mono text-[#5A5A40] text-sm md:text-base">
                      <span className="font-bold mr-2">CAGR =</span>
                      <div className="inline-flex flex-col items-center">
                        <div className="flex items-center">
                          <span className="text-lg md:text-xl font-sans mr-0.5">(</span>
                          <div className="inline-flex flex-col items-center text-xs">
                            <span className="border-b border-[#5A5A40] pb-0.5">V<sub>final</sub></span>
                            <span className="pt-0.5">V<sub>inicial</sub></span>
                          </div>
                          <span className="text-lg md:text-xl font-sans ml-0.5">)</span>
                          <span className="text-xs align-super -mt-3"><sup>1 / n</sup></span>
                        </div>
                      </div>
                      <span className="ml-2 font-bold">- 1</span>
                    </div>

                    <div className="text-left space-y-2 text-xs text-[#5A5A40] pt-2">
                      <span className="font-bold block text-[10px] uppercase text-[#8E9299]">Donde:</span>
                      <ul className="space-y-1.5 list-disc pl-4">
                        <li><strong>V_final</strong> = valor en el último período ({cagrResult.v_final.toLocaleString('en-US')} en {cagrResult.lastYear})</li>
                        <li><strong>V_inicial</strong> = valor en el primer período ({cagrResult.v_inicial.toLocaleString('en-US')} en {cagrResult.firstYear})</li>
                        <li><strong>n</strong> = número de años transcurridos ({cagrResult.n} años)</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Right chart card */}
                <div className="lg:col-span-7 bg-white p-4 rounded-2xl border border-black/5 flex flex-col justify-between">
                  <h3 className="text-xs uppercase font-bold tracking-widest text-[#8E9299] mb-4">Proyección de Tendencia Compuesta</h3>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                        <XAxis type="number" dataKey="x" name="Año" domain={['dataMin - 1', 'dataMax + 1']} tick={{ fontSize: 13, fontFamily: 'JetBrains Mono' }} />
                        <YAxis type="number" dataKey="y" name="TDPA" domain={['dataMin - 100', 'auto']} tick={{ fontSize: 13, fontFamily: 'JetBrains Mono' }} />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} wrapperStyle={{ fontFamily: 'JetBrains Mono' }} formatter={(value: any, name: any) => [typeof value === 'number' ? value.toLocaleString('en-US', { maximumFractionDigits: 1 }) : value, name]} />
                        <Scatter 
                          name="Datos Reales" 
                          data={rawData.map(p => ({ x: p.year, y: p.tdpa }))} 
                          fill="#8E9299" 
                        />
                        <Scatter 
                          name="Curva CAGR" 
                          data={Array.from({ length: 50 }, (_, i) => {
                            const year = cagrResult.firstYear + (i / 49) * cagrResult.n;
                            const y = cagrResult.v_inicial * Math.pow(1 + cagrResult.rate / 100, year - cagrResult.firstYear);
                            return { x: year, y };
                          })} 
                          line={{ stroke: '#D97706', strokeWidth: 4 }} 
                          shape={() => null}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-4 p-3 bg-amber-500/[0.02] border border-amber-500/10 rounded-xl text-[11px] text-[#5A5A40]">
                    La línea naranja representa la curva de crecimiento exponencial uniforme que conecta exactamente el primer año ({cagrResult.firstYear}) con el último ({cagrResult.lastYear}) a una tasa anual compuesta constante de <strong>{cagrResult.rate.toFixed(2)}%</strong>.
                  </div>
                </div>
              </div>
            </div>

            {/* KPI details */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-black/5 flex flex-col justify-between">
                <span className="text-xs uppercase text-[#8E9299] font-bold block mb-2">Valor Inicial (V₀)</span>
                <div>
                  <span className="text-2xl font-bold font-mono text-[#5A5A40] block">{cagrResult.v_inicial.toLocaleString('en-US')}</span>
                  <span className="text-xs text-[#8E9299]">Año {cagrResult.firstYear}</span>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-black/5 flex flex-col justify-between">
                <span className="text-xs uppercase text-[#8E9299] font-bold block mb-2">Valor Final (V<sub>n</sub>)</span>
                <div>
                  <span className="text-2xl font-bold font-mono text-[#5A5A40] block">{cagrResult.v_final.toLocaleString('en-US')}</span>
                  <span className="text-xs text-[#8E9299]">Año {cagrResult.lastYear}</span>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-black/5 flex flex-col justify-between">
                <span className="text-xs uppercase text-[#8E9299] font-bold block mb-2">Períodos Transcurridos (n)</span>
                <div>
                  <span className="text-2xl font-bold font-mono text-[#5A5A40] block">{cagrResult.n}</span>
                  <span className="text-xs text-[#8E9299]">Años transcurridos</span>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-amber-500/20 bg-amber-500/[0.01] flex flex-col justify-between">
                <span className="text-xs uppercase text-amber-600 font-bold block mb-2">Tasa CAGR Calculada</span>
                <div>
                  <span className="text-2xl font-bold font-mono text-amber-600 block">{cagrResult.rate.toFixed(2)}%</span>
                  <span className="text-xs text-amber-500">Tasa constante anual</span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'resumen': {
        const linModel = regressionModels.find(m => m.name.includes('Lineal'));
        const expModel = regressionModels.find(m => m.name === 'Exponencial');
        const logModel = regressionModels.find(m => m.name === 'Logarítmica');

        const summaryCards = [
          {
            name: 'Mínimos Cuadrados (Lineal)',
            rate: linModel ? linModel.growthRate : 0,
            r2: linModel ? linModel.r2 : 0,
            equation: linModel ? linModel.equation : 'N/A',
            formula: 'i = [(yn / y0)^(1/(n-1)) - 1] × 100',
            status: linModel ? (linModel.r2 > 0.85 ? 'Ajuste Representativo' : 'Ajuste Pobre') : 'N/A',
            color: 'border-emerald-500/10 hover:border-emerald-500/40 bg-emerald-500/[0.02]',
            textColor: 'text-emerald-600',
            badgeBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
            icon: LineChartIcon,
          },
          {
            name: 'Exponencial',
            rate: expModel ? expModel.growthRate : 0,
            r2: expModel ? expModel.r2 : 0,
            equation: expModel ? expModel.equation : 'N/A',
            formula: 'i = (e^b - 1) × 100',
            status: expModel ? (expModel.r2 > 0.85 ? 'Ajuste Representativo' : 'Ajuste Pobre') : 'N/A',
            color: 'border-orange-500/10 hover:border-orange-500/40 bg-orange-500/[0.02]',
            textColor: 'text-orange-600',
            badgeBg: 'bg-orange-50 text-orange-700 border border-orange-200',
            icon: Activity,
          },
          {
            name: 'Logarítmica',
            rate: logModel ? logModel.growthRate : 0,
            r2: logModel ? logModel.r2 : 0,
            equation: logModel ? logModel.equation : 'N/A',
            formula: 'i = [(yn / y0)^(1/(n-1)) - 1] × 100',
            status: logModel ? (logModel.r2 > 0.85 ? 'Ajuste Representativo' : 'Ajuste Pobre') : 'N/A',
            color: 'border-purple-500/10 hover:border-purple-500/40 bg-purple-500/[0.02]',
            textColor: 'text-purple-600',
            badgeBg: 'bg-purple-50 text-purple-700 border border-purple-200',
            icon: BarChart3,
          },
          {
            name: 'Media Geométrica',
            rate: tf,
            r2: null,
            equation: 'Tf = (i₁ × i₂ × ... × in)^(1/n)',
            formula: `Media de tasas entre 1.0% y ${tcMax}%`,
            status: `Basado en ${n_filtered} tasas válidas`,
            color: 'border-cyan-500/10 hover:border-cyan-500/40 bg-cyan-500/[0.02]',
            textColor: 'text-cyan-600',
            badgeBg: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
            icon: Sigma,
          },
          {
            name: 'CAGR',
            rate: cagrResult.rate,
            r2: null,
            equation: 'CAGR = (V_final / V_inicial)^(1 / n) - 1',
            formula: 'Tasa constante compuesto punto a punto',
            status: 'Anual Compuesto',
            color: 'border-amber-500/10 hover:border-amber-500/40 bg-amber-500/[0.02]',
            textColor: 'text-amber-600',
            badgeBg: 'bg-amber-50 text-amber-700 border border-amber-200',
            icon: Percent,
          }
        ];

        const chartRates = summaryCards.map(c => ({
          name: c.name,
          rate: parseFloat(c.rate.toFixed(2)),
          color: c.name.includes('Lineal') ? '#10B981' : c.name === 'Exponencial' ? '#F97316' : c.name === 'Logarítmica' ? '#A855F7' : c.name === 'Media Geométrica' ? '#06B6D4' : '#D97706'
        }));

        const maxRate = Math.max(...chartRates.map(d => d.rate), 1);

        return (
          <div className="space-y-8">
            {/* Header section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="font-serif text-2xl italic text-[#5A5A40]">Resumen de Métodos</h2>
                <p className="text-sm text-[#8E9299] mt-1">Comparativa completa de las 5 formas de obtener las tasas de crecimiento.</p>
              </div>
              {decisionResult.method !== 'N/A' && (
                <div className="px-4 py-2 rounded-full bg-[#5A5A40]/10 text-[#5A5A40] text-xs font-bold uppercase tracking-wider font-mono">
                  Recomendado: {decisionResult.method}
                </div>
              )}
            </div>

            {/* Grid of cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {summaryCards.map((card, idx) => (
                <div key={idx} className={cn("bg-white p-5 rounded-2xl border transition-all duration-300 flex flex-col justify-between", card.color)}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-widest text-[#8E9299]">{card.name}</span>
                      <card.icon className={cn("w-5 h-5", card.textColor)} />
                    </div>
                    <div>
                      <span className="text-xs uppercase text-[#8E9299] block mb-1">Tasa de Crecimiento</span>
                      <span className={cn("text-3.5xl font-bold font-mono tracking-tight", card.textColor)}>
                        {card.rate.toFixed(2)}%
                      </span>
                    </div>
                    <div className="pt-2 border-t border-black/5 space-y-2">
                      <div>
                        <span className="text-[10px] uppercase text-[#8E9299] block font-semibold">Fórmula / Ecuación</span>
                        <span className="text-xs font-mono text-[#5A5A40] truncate block" title={card.equation}>
                          {card.equation}
                        </span>
                      </div>
                      {card.r2 !== null ? (
                        <div>
                          <span className="text-[10px] uppercase text-[#8E9299] block font-semibold">Coeficiente R²</span>
                          <span className={cn("text-xs font-mono font-bold", card.r2 > 0.85 ? "text-emerald-600" : "text-red-500")}>
                            {card.r2.toFixed(4)}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <span className="text-[10px] uppercase text-[#8E9299] block font-semibold">Coeficiente R²</span>
                          <span className="text-xs font-mono text-[#8E9299]">No aplica (N/A)</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 pt-2 border-t border-black/5">
                    <span className={cn("inline-block text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full", card.badgeBg)}>
                      {card.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Comparative Table */}
              <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-black/5 flex flex-col justify-between">
                <div>
                  <h3 className="font-serif text-lg italic text-[#5A5A40] mb-4">Tabla Comparativa</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-black/5 text-xs uppercase tracking-wider text-[#8E9299]">
                          <th className="pb-2 font-bold">Método</th>
                          <th className="pb-2 font-bold">Tasa (i)</th>
                          <th className="pb-2 font-bold">R²</th>
                          <th className="pb-2 font-bold">Ajuste</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5">
                        {summaryCards.map((card, i) => (
                          <tr key={i} className="hover:bg-[#F5F2ED]/20 transition-colors">
                            <td className="py-3 font-serif text-[#5A5A40] font-medium">{card.name}</td>
                            <td className="py-3 font-mono font-bold text-sm">{card.rate.toFixed(2)}%</td>
                            <td className="py-3 font-mono text-xs">
                              {card.r2 !== null ? card.r2.toFixed(4) : '-'}
                            </td>
                            <td className="py-3">
                              <span className={cn("text-[10px] uppercase font-bold px-2 py-0.5 rounded-full", card.badgeBg)}>
                                {card.name === 'Media Geométrica' ? 'Filtro Activo' : card.name === 'CAGR' ? 'Anual Compuesto' : (card.r2 !== null && card.r2 > 0.85 ? 'Representativo' : 'Pobre')}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="mt-6 p-4 bg-[#F5F2ED] rounded-xl border border-[#5A5A40]/10 text-xs text-[#5A5A40] leading-relaxed space-y-2">
                  <div>
                    <span className="font-bold block uppercase tracking-wider text-[10px] text-[#8E9299] mb-1">Criterio de Decisión:</span>
                    Si alguna de las regresiones obtiene un coeficiente de determinación <span className="font-bold">R² {'>'} 0.85</span>, se selecciona el modelo de mejor ajuste. De lo contrario, si la tasa del <span className="font-bold">CAGR</span> es mayor que las tres de regresión y menor que la <span className="font-bold">Media Geométrica (Tf)</span>, se selecciona la tasa CAGR. Si es negativa o mayor/igual (mucho mayor) a la media geométrica, se selecciona la Media Geométrica.
                  </div>
                  <div className="pt-2 border-t border-black/10">
                    <span className="font-bold text-[10px] uppercase text-[#F27D26] block mb-0.5">Aplicación en este caso:</span>
                    <p className="font-mono text-xs">{decisionResult.reason}</p>
                  </div>
                </div>
              </div>

              {/* Graphic comparison */}
              <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                <h3 className="font-serif text-lg italic text-[#5A5A40] mb-6">Comparativa de Tasas (%)</h3>
                <div className="space-y-4">
                  {chartRates.map((item, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-[#5A5A40]">{item.name}</span>
                        <span className="font-mono font-bold" style={{ color: item.color }}>{item.rate.toFixed(2)}%</span>
                      </div>
                      <div className="h-3 w-full bg-black/5 rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-500"
                          style={{ 
                            width: `${Math.max(1, (item.rate / maxRate) * 100)}%`,
                            backgroundColor: item.color
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-8 pt-4 border-t border-black/5 flex items-center justify-between">
                  <span className="text-[10px] uppercase text-[#8E9299] font-bold">Tasa de Diseño Elegida:</span>
                  <span className="text-xl font-bold font-mono text-[#F27D26]">{finalGrowthRate.toFixed(2)}%</span>
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'resultados':
        return (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
              <h2 className="font-serif text-2xl italic text-[#5A5A40] mb-6">Evolución del TDPA</h2>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={processedData} margin={{ top: 30, right: 15, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                    <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fontSize: 13, fill: '#8E9299', fontFamily: 'JetBrains Mono' }} dy={10} />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 13, fill: '#8E9299', fontFamily: 'JetBrains Mono' }} 
                      domain={[processedData.length > 0 ? Math.max(0, Math.min(...processedData.map(d => d.tdpa)) - 100) : 0, 'auto']} 
                    />
                    <Tooltip cursor={{ fill: '#F5F2ED' }} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '14px', fontFamily: 'JetBrains Mono' }} formatter={(value: any, name: any) => [typeof value === 'number' ? value.toLocaleString('en-US') : value, 'TDPA']} />
                    <Bar dataKey="tdpa" fill="#5A5A40" radius={[6, 6, 0, 0]} barSize={50}>
                      {processedData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.tdpa === Math.max(...processedData.map(d => d.tdpa)) ? '#F27D26' : '#5A5A40'} />
                      ))}
                      <LabelList dataKey="tdpa" position="top" fontSize={13} fill="#5A5A40" formatter={(val: number) => val.toLocaleString('en-US')} offset={10} style={{ fontFamily: 'JetBrains Mono' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="bg-[#5A5A40] text-white p-6 rounded-[24px] shadow-xl relative overflow-hidden">
              <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <TrendingUp className="w-6 h-6 text-[#F27D26]" />
                    <h2 className="font-serif text-2xl italic">Conclusión Técnica</h2>
                  </div>
                  <p className="text-base leading-relaxed opacity-95 font-light">
                    {decisionResult.method !== 'Media Geométrica' && decisionResult.method !== 'CAGR' ? (
                      <>
                        El modelo <span className="font-bold text-[#F27D26]">{decisionResult.method}</span> presenta un ajuste representativo con un 
                        <span className="font-bold"> R² de {bestModel?.r2.toFixed(4)}</span>. Se recomienda utilizar su tasa de crecimiento proyectada.
                      </>
                    ) : decisionResult.method === 'CAGR' ? (
                      <>
                        Ningún modelo de regresión alcanzó el umbral de representatividad (<span className="font-bold">R² &gt; 0.85</span>). 
                        Dado que la tasa CAGR (<span className="font-bold text-[#F27D26]">{decisionResult.rate.toFixed(2)}%</span>) cumple con ser superior a los modelos de regresión y menor que la media geométrica, se ha seleccionado el método <span className="font-bold text-[#F27D26]">CAGR</span> como tasa de diseño.
                      </>
                    ) : (
                      <>
                        Ningún modelo de regresión alcanzó el umbral de representatividad (<span className="font-bold">R² &gt; 0.85</span>). 
                        Se ha procedido a calcular la tasa de diseño mediante la <span className="font-bold text-[#F27D26]">Media Geométrica (Tf)</span> de las tasas interanuales filtradas al no cumplir el CAGR con los criterios de selección.
                      </>
                    )}
                  </p>

                  <div className="pt-4 border-t border-white/10 space-y-3 text-xs leading-relaxed">
                    <div>
                      <span className="font-bold uppercase tracking-wider text-[10px] text-[#F27D26] block mb-1">Criterio de Decisión:</span>
                      <p className="opacity-80">
                        Si alguna de las regresiones obtiene un coeficiente de determinación <span className="font-bold">R² &gt; 0.85</span>, se selecciona el modelo de mejor ajuste. De lo contrario, si la tasa del <span className="font-bold">CAGR</span> es mayor que las tres de regresión y menor que la <span className="font-bold">Media Geométrica (Tf)</span>, se selecciona la tasa CAGR. Si es negativa o mayor/igual (mucho mayor) a la media geométrica, se selecciona la Media Geométrica.
                      </p>
                    </div>
                    <div>
                      <span className="font-bold uppercase tracking-wider text-[10px] text-[#F27D26] block mb-1">Aplicación en este caso:</span>
                      <p className="font-mono text-[11px] bg-black/20 p-2 rounded-lg border border-white/5">
                        {decisionResult.reason}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-center justify-center p-6 bg-white/10 backdrop-blur-md rounded-[24px] border border-white/20">
                  <span className="text-xs uppercase font-bold tracking-[0.2em] opacity-60 mb-1">Tasa Elegida (Criterio de Decisión)</span>
                  <span className="text-5xl font-serif text-[#F27D26] font-bold">{finalGrowthRate.toFixed(2)}%</span>
                  <span className="mt-2 text-xs font-mono font-bold px-3 py-1 bg-white/10 rounded-full uppercase tracking-wider text-white">
                    Método: {decisionResult.method}
                  </span>
                  <div className="mt-4 flex gap-4 text-xs uppercase font-bold tracking-widest opacity-40">
                    <span>{rawData[0]?.year} → {rawData[rawData.length-1]?.year}</span>
                    <span>•</span>
                    <span>{rawData.length} Años</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2ED] text-[#1A1A1A] font-sans">
      {/* Top Navigation Bar */}
      <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-black/5 px-4 py-3 md:px-6">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <button 
              onClick={() => setActiveSection('dashboard')}
              className="flex items-center gap-2 group shrink-0"
            >
              <div className="p-2 rounded-lg bg-[#5A5A40] text-white group-hover:bg-[#F27D26] transition-colors">
                <LayoutDashboard className="w-4 h-4" />
              </div>
              <span className="font-serif italic text-2xl text-[#5A5A40] hidden xs:block">TDPA Analyzer</span>
            </button>

            {/* Mobile Inputs Toggle or just show them smaller */}
            <div className="flex items-center gap-3 md:gap-6">
              {/* Inputs removed from here */}
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1 -mx-2 px-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id as Section)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap",
                  activeSection === item.id 
                    ? "bg-[#5A5A40] text-white shadow-sm" 
                    : "text-[#8E9299] hover:bg-black/5"
                )}
              >
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">
                  {item.label.includes('Lineal') ? 'Mín. Cuadr.' : 
                   item.label === 'Exponencial' ? 'Exp.' : 
                   item.label === 'Logarítmica' ? 'Log.' : 
                   item.label === 'Media Geométrica' ? 'Geom.' :
                   item.label === 'CAGR (Anual Compuesto)' ? 'CAGR' :
                   item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-4 md:p-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {renderContent()}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="max-w-7xl mx-auto p-10 border-t border-black/5 flex flex-col md:flex-row justify-between items-center gap-4 text-[#8E9299]">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4" />
          <span className="text-[10px] uppercase font-bold tracking-widest text-center md:text-left">
            INGENIERÍA DE TRÁNSITO - TASA DE CRECIMIENTO, desarrollo por M. en I. Martín Olvera Corona, tel: 9616622614 email: incimoc@gmail.com
          </span>
        </div>
        <p className="text-[10px] uppercase font-bold tracking-widest">© 2026 • TDPA Pro v2.0</p>
      </footer>
    </div>
  );
}
