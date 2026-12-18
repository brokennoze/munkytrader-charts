import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';
import type { WatchlistItem } from '../types/market';

const PAPER_POSITIONS_STORAGE_KEY = 'chartview_paper_positions_v1';
const PAPER_TRADES_STORAGE_KEY = 'chartview_paper_closed_trades_v1';
const PAPER_PENDING_ORDERS_STORAGE_KEY = 'chartview_paper_pending_orders_v1';
const PAPER_LEVERAGE_STORAGE_KEY = 'chartview_paper_leverage_v1';
const PAPER_LEVERAGE_OPTIONS = [1, 5, 10, 20] as const;
type LeverageOption = (typeof PAPER_LEVERAGE_OPTIONS)[number];
const PAPER_ACCOUNT_BALANCE = 10000;

type PositionSide = 'LONG' | 'SHORT';
type OrderType = 'MARKET' | 'LIMIT' | 'STOP';
type SizingMode = 'QTY' | 'RISK_PCT' | 'RISK_USD';
type PanelTab = 'TRADE' | 'DOM' | 'ANALYTICS' | 'TESTER';
type CloseReason = 'TP' | 'SL' | 'MANUAL';
type StrategyPreset = 'SMA_CROSSOVER' | 'RSI_MEAN_REVERSION' | 'BREAKOUT';

interface BacktestResult {
  strategy: StrategyPreset;
  symbol: string;
  initialCapital: number;
  finalEquity: number;
  netProfit: number;
  netProfitPct: number;
  winRate: number | null;
  profitFactor: number | null;
  maxDrawdown: number;
  maxDrawdownPct: number;
  totalTrades: number;
  equityPoints: number[];
}

const STRATEGY_LABELS: Record<StrategyPreset, string> = {
  SMA_CROSSOVER: 'SMA Crossover',
  RSI_MEAN_REVERSION: 'RSI Mean Reversion',
  BREAKOUT: 'Breakout',
};

const OPTIMIZER_STRATEGIES: StrategyPreset[] = ['SMA_CROSSOVER', 'RSI_MEAN_REVERSION', 'BREAKOUT'];
const OPTIMIZER_RISK_LEVELS = [1, 2, 5];

const runStrategyBacktest = (
  symbol: string,
  basePrice: number,
  strategy: StrategyPreset,
  initialCapital: number,
  riskPct: number,
): BacktestResult => {
  const safeCapital = initialCapital > 0 ? initialCapital : 10000;
  const safeRiskPct = riskPct > 0 && riskPct <= 100 ? riskPct : 2;
  const startPrice = basePrice > 0 ? basePrice : 100;

  // Deterministic seed from symbol
  let seed = 2166136261;
  for (let i = 0; i < symbol.length; i += 1) {
    seed ^= symbol.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = (): number => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 10000) / 10000;
  };

  // Generate 120 deterministic close prices
  const bars = 120;
  const closes: number[] = [startPrice];
  for (let i = 1; i < bars; i += 1) {
    const wave = Math.sin(i * 0.22) * 0.008 + Math.cos(i * 0.09) * 0.005;
    const noise = (nextRand() - 0.495) * 0.018;
    const prev = closes[i - 1];
    closes.push(Math.max(0.01, prev * (1 + wave + noise)));
  }

  let equity = safeCapital;
  const equityPoints: number[] = [equity];
  let inPosition = false;
  let entryPrice = 0;
  let positionQty = 0;
  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalTrades = 0;
  let peakEquity = equity;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;

  const sma = (idx: number, period: number): number => {
    let sum = 0;
    for (let j = idx - period + 1; j <= idx; j += 1) {
      sum += closes[j];
    }
    return sum / period;
  };

  const rsi = (idx: number, period: number): number => {
    let gains = 0;
    let losses = 0;
    for (let j = idx - period + 1; j <= idx; j += 1) {
      const diff = closes[j] - closes[j - 1];
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }
    if (losses === 0) return 100;
    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  };

  for (let i = 15; i < bars; i += 1) {
    const price = closes[i];
    let buySignal = false;
    let sellSignal = false;

    if (strategy === 'SMA_CROSSOVER') {
      const fastPrev = sma(i - 1, 5);
      const slowPrev = sma(i - 1, 15);
      const fastCurr = sma(i, 5);
      const slowCurr = sma(i, 15);
      buySignal = fastPrev <= slowPrev && fastCurr > slowCurr;
      sellSignal = fastPrev >= slowPrev && fastCurr < slowCurr;
    } else if (strategy === 'RSI_MEAN_REVERSION') {
      const r = rsi(i, 14);
      buySignal = r < 40;
      sellSignal = r > 60;
    } else {
      let high10 = -Infinity;
      let low10 = Infinity;
      for (let j = i - 10; j < i; j += 1) {
        if (closes[j] > high10) high10 = closes[j];
        if (closes[j] < low10) low10 = closes[j];
      }
      buySignal = price > high10;
      sellSignal = price < low10;
    }

    if (!inPosition && buySignal) {
      const riskAmount = equity * (safeRiskPct / 100);
      const stopDistance = price * 0.02;
      positionQty = stopDistance > 0 ? riskAmount / stopDistance : 0;
      entryPrice = price;
      inPosition = positionQty > 0;
    } else if (inPosition && (sellSignal || i === bars - 1)) {
      const pnl = (price - entryPrice) * positionQty;
      equity += pnl;
      totalTrades += 1;
      if (pnl > 0) {
        wins += 1;
        grossProfit += pnl;
      } else if (pnl < 0) {
        grossLoss += Math.abs(pnl);
      }
      equityPoints.push(equity);
      if (equity > peakEquity) peakEquity = equity;
      const dd = peakEquity - equity;
      if (dd > maxDrawdown) {
        maxDrawdown = dd;
        maxDrawdownPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
      }
      inPosition = false;
      positionQty = 0;
    }
  }

  const netProfit = equity - safeCapital;
  const netProfitPct = safeCapital > 0 ? (netProfit / safeCapital) * 100 : 0;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : null;
  const profitFactor =
    totalTrades === 0
      ? null
      : grossLoss === 0
        ? grossProfit > 0
          ? Infinity
          : 0
        : grossProfit / grossLoss;

  return {
    strategy,
    symbol,
    initialCapital: safeCapital,
    finalEquity: equity,
    netProfit,
    netProfitPct,
    winRate,
    profitFactor,
    maxDrawdown,
    maxDrawdownPct,
    totalTrades,
    equityPoints,
  };
};

interface PendingOrder {
  id: string;
  symbol: string;
  side: PositionSide;
  orderType: Exclude<OrderType, 'MARKET'>;
  triggerPrice: number;
  quantity: number;
  createdAt: number;
  tp?: number;
  sl?: number;
  trailPct?: number;
}

interface PaperPosition {
  id: string;
  symbol: string;
  side: PositionSide;
  entryPrice: number;
  quantity: number;
  openedAt: number;
  tp?: number;
  sl?: number;
  trailPct?: number;
}

interface ClosedTrade {
  id: string;
  symbol: string;
  side: PositionSide;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  realizedPnl: number;
  openedAt: number;
  closedAt: number;
  closeReason: CloseReason;
  tag?: 'Breakout' | 'Reversal' | 'Scalp' | 'News';
}

interface PaperTradingPanelProps {
  activeSymbol: string;
  currentPrice: number;
  items: WatchlistItem[];
}

const formatPrice = (price: number): string =>
  price < 10 ? price.toFixed(4) : price.toFixed(2);

const formatSignedCurrency = (value: number): string => {
  const abs = Math.abs(value);
  const formatted = abs < 10 ? abs.toFixed(2) : abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${value >= 0 ? '+' : '-'}$${formatted}`;
};

export const PaperTradingPanel: React.FC<PaperTradingPanelProps> = React.memo(({
  activeSymbol,
  currentPrice,
  items,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>('TRADE');
  const [journalTagFilter, setJournalTagFilter] = useState<
    'ALL' | 'Breakout' | 'Reversal' | 'Scalp' | 'News'
  >('ALL');
  const [journalSearch, setJournalSearch] = useState('');
  const [testerStrategy, setTesterStrategy] = useState<StrategyPreset>('SMA_CROSSOVER');
  const [testerCapitalInput, setTesterCapitalInput] = useState('10000');
  const [testerRiskPctInput, setTesterRiskPctInput] = useState('2');
  const [testerResult, setTesterResult] = useState<BacktestResult>(() =>
    runStrategyBacktest(activeSymbol, currentPrice, 'SMA_CROSSOVER', 10000, 2),
  );
  const [optimizationResults, setOptimizationResults] = useState<Array<{ riskPct: number; result: BacktestResult }>>([]);
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [triggerPriceInput, setTriggerPriceInput] = useState('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [sizingMode, setSizingMode] = useState<SizingMode>('QTY');
  const [orderRiskInput, setOrderRiskInput] = useState('1');
  const [orderTpInput, setOrderTpInput] = useState('');
  const [orderSlInput, setOrderSlInput] = useState('');
  const [orderTrailInput, setOrderTrailInput] = useState('');
  const [riskPctInput, setRiskPctInput] = useState('1');
  const [entryPriceOverride, setEntryPriceOverride] = useState<string | null>(null);
  const [stopLossInput, setStopLossInput] = useState('');
  const [takeProfitInput, setTakeProfitInput] = useState('');
  const [positions, setPositions] = useState<PaperPosition[]>(() => {
    try {
      const raw = localStorage.getItem(PAPER_POSITIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PaperPosition[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>(() => {
    try {
      const raw = localStorage.getItem(PAPER_TRADES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ClosedTrade[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>(() => {
    try {
      const raw = localStorage.getItem(PAPER_PENDING_ORDERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingOrder[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [leverage, setLeverage] = useState<LeverageOption>(() => {
    try {
      const raw = localStorage.getItem(PAPER_LEVERAGE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 1;
      if (PAPER_LEVERAGE_OPTIONS.includes(parsed as LeverageOption)) {
        return parsed as LeverageOption;
      }
    } catch {
      // Ignore storage errors
    }
    return 1;
  });

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_POSITIONS_STORAGE_KEY, JSON.stringify(positions));
    } catch {
      // Ignore storage errors
    }
  }, [positions]);

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_TRADES_STORAGE_KEY, JSON.stringify(closedTrades));
    } catch {
      // Ignore storage errors
    }
  }, [closedTrades]);

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_PENDING_ORDERS_STORAGE_KEY, JSON.stringify(pendingOrders));
    } catch {
      // Ignore storage errors
    }
  }, [pendingOrders]);

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_LEVERAGE_STORAGE_KEY, String(leverage));
    } catch {
      // Ignore storage errors
    }
  }, [leverage]);

  useEffect(() => {
    const handleQuickOrder = (event: Event) => {
      const customEvent = event as CustomEvent<{
        symbol?: string;
        side?: PositionSide;
        price?: number;
      }>;
      const detail = customEvent.detail;
      if (!detail) return;
      const { symbol, side, price } = detail;
      if (
        typeof symbol !== 'string' ||
        !symbol ||
        (side !== 'LONG' && side !== 'SHORT') ||
        typeof price !== 'number' ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        return;
      }

      const parsedQty = Number(quantityInput);
      const quantity = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;

      const newPosition: PaperPosition = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol,
        side,
        entryPrice: price,
        quantity,
        openedAt: Date.now(),
      };
      setPositions((prev) => [newPosition, ...prev]);
    };

    window.addEventListener('chartview:quick-order', handleQuickOrder);
    return () => {
      window.removeEventListener('chartview:quick-order', handleQuickOrder);
    };
  }, [quantityInput]);

  const entryPriceInput =
    entryPriceOverride ?? (Number.isFinite(currentPrice) && currentPrice > 0 ? formatPrice(currentPrice) : '');

  const calcResult = useMemo(() => {
    const riskPct = Number(riskPctInput);
    const entry = Number(entryPriceInput);
    const stopLoss = Number(stopLossInput);
    const takeProfit = Number(takeProfitInput);

    const hasValidRisk = Number.isFinite(riskPct) && riskPct > 0;
    const riskAmount = hasValidRisk ? PAPER_ACCOUNT_BALANCE * (riskPct / 100) : null;

    const hasValidEntryAndStop =
      Number.isFinite(entry) &&
      entry > 0 &&
      Number.isFinite(stopLoss) &&
      stopLoss > 0 &&
      entry !== stopLoss;

    const riskPerUnit = hasValidEntryAndStop ? Math.abs(entry - stopLoss) : null;
    const recommendedQty =
      riskAmount !== null && riskPerUnit !== null && riskPerUnit > 0
        ? riskAmount / riskPerUnit
        : null;

    const hasValidTakeProfit =
      Number.isFinite(entry) &&
      entry > 0 &&
      Number.isFinite(takeProfit) &&
      takeProfit > 0 &&
      takeProfit !== entry;

    const rewardPerUnit = hasValidTakeProfit ? Math.abs(takeProfit - entry) : null;
    const potentialReward =
      recommendedQty !== null && rewardPerUnit !== null
        ? recommendedQty * rewardPerUnit
        : null;

    const rrRatio =
      riskPerUnit !== null && riskPerUnit > 0 && rewardPerUnit !== null
        ? rewardPerUnit / riskPerUnit
        : null;

    return {
      riskAmount,
      recommendedQty,
      potentialReward,
      rrRatio,
    };
  }, [riskPctInput, entryPriceInput, stopLossInput, takeProfitInput]);

  const rrColor =
    calcResult.rrRatio === null
      ? '#787b86'
      : calcResult.rrRatio >= 2.0
        ? '#26a69a'
        : calcResult.rrRatio >= 1.0
          ? '#f59e0b'
          : '#ef5350';

  const handleUseCalculatedQty = () => {
    if (calcResult.recommendedQty === null || calcResult.recommendedQty <= 0) return;
    const formatted =
      calcResult.recommendedQty >= 1
        ? calcResult.recommendedQty.toFixed(2)
        : calcResult.recommendedQty.toFixed(4);
    setQuantityInput(formatted);
  };

  const priceBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.symbol, item.price);
    }
    return map;
  }, [items]);

  const parsedQty = Number(quantityInput);
  const parsedTrigger = Number(triggerPriceInput);
  const hasValidTrigger =
    orderType === 'MARKET' ||
    (triggerPriceInput.trim() !== '' && Number.isFinite(parsedTrigger) && parsedTrigger > 0);
  const orderRefPrice = orderType === 'MARKET' ? currentPrice : parsedTrigger;
  const hasValidOrderRefPrice = Number.isFinite(orderRefPrice) && orderRefPrice > 0;

  const orderSizing = useMemo(() => {
    const parsedTp = Number(orderTpInput);
    const parsedSl = Number(orderSlInput);
    const hasTp = orderTpInput.trim() !== '' && Number.isFinite(parsedTp) && parsedTp > 0;
    const hasSl = orderSlInput.trim() !== '' && Number.isFinite(parsedSl) && parsedSl > 0;
    const parsedRisk = Number(orderRiskInput);
    const hasRisk = orderRiskInput.trim() !== '' && Number.isFinite(parsedRisk) && parsedRisk > 0;

    let effectiveQty = parsedQty;
    if (sizingMode !== 'QTY') {
      const riskDollars =
        sizingMode === 'RISK_PCT' ? PAPER_ACCOUNT_BALANCE * (parsedRisk / 100) : parsedRisk;
      if (hasValidOrderRefPrice && hasSl && hasRisk && parsedSl !== orderRefPrice) {
        effectiveQty = riskDollars / Math.abs(orderRefPrice - parsedSl);
      } else {
        effectiveQty = NaN;
      }
    }

    const hasValidQty = Number.isFinite(effectiveQty) && effectiveQty > 0;
    const estRisk =
      hasValidOrderRefPrice && hasSl && hasValidQty
        ? Math.abs(orderRefPrice - parsedSl) * effectiveQty
        : null;
    const estReward =
      hasValidOrderRefPrice && hasTp && hasValidQty
        ? Math.abs(parsedTp - orderRefPrice) * effectiveQty
        : null;
    const rrRatio =
      estRisk !== null && estRisk > 0 && estReward !== null ? estReward / estRisk : null;

    return {
      effectiveQty,
      hasValidQty,
      estRisk,
      estReward,
      rrRatio,
    };
  }, [sizingMode, parsedQty, orderRiskInput, orderTpInput, orderSlInput, orderRefPrice, hasValidOrderRefPrice]);

  const applyBracketPreset = (slPct: number, rrMultiplier: number) => {
    if (!hasValidOrderRefPrice) return;
    const parsedSl = Number(orderSlInput);
    const hasExistingSl =
      orderSlInput.trim() !== '' &&
      Number.isFinite(parsedSl) &&
      parsedSl > 0 &&
      parsedSl !== orderRefPrice;

    if (slPct > 0) {
      const sl = orderRefPrice * (1 - slPct);
      const tp = orderRefPrice * (1 + slPct * rrMultiplier);
      setOrderSlInput(formatPrice(sl));
      setOrderTpInput(formatPrice(tp));
    } else if (hasExistingSl) {
      const slDist = Math.abs(orderRefPrice - parsedSl);
      const direction = parsedSl < orderRefPrice ? 1 : -1;
      const tp = Math.max(0.0001, orderRefPrice + direction * slDist * rrMultiplier);
      setOrderTpInput(formatPrice(tp));
    } else {
      const defaultSlPct = 0.01;
      const sl = orderRefPrice * (1 - defaultSlPct);
      const tp = orderRefPrice * (1 + defaultSlPct * rrMultiplier);
      setOrderSlInput(formatPrice(sl));
      setOrderTpInput(formatPrice(tp));
    }
  };

  const canSubmitOrder =
    orderSizing.hasValidQty &&
    Number.isFinite(currentPrice) &&
    currentPrice > 0 &&
    hasValidTrigger;

  const placeOrder = (side: PositionSide) => {
    if (!canSubmitOrder) return;
    const parsedTp = Number(orderTpInput);
    const parsedSl = Number(orderSlInput);
    const parsedTrail = Number(orderTrailInput);
    const tp = orderTpInput.trim() !== '' && Number.isFinite(parsedTp) && parsedTp > 0 ? parsedTp : undefined;
    const sl = orderSlInput.trim() !== '' && Number.isFinite(parsedSl) && parsedSl > 0 ? parsedSl : undefined;
    const trailPct =
      orderTrailInput.trim() !== '' && Number.isFinite(parsedTrail) && parsedTrail > 0 ? parsedTrail : undefined;

    if (orderType === 'MARKET') {
      const initialSl =
        sl !== undefined
          ? sl
          : trailPct !== undefined
            ? side === 'LONG'
              ? currentPrice * (1 - trailPct / 100)
              : currentPrice * (1 + trailPct / 100)
            : undefined;
      const newPosition: PaperPosition = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: activeSymbol,
        side,
        entryPrice: currentPrice,
        quantity: orderSizing.effectiveQty,
        openedAt: Date.now(),
        ...(tp !== undefined ? { tp } : {}),
        ...(initialSl !== undefined ? { sl: initialSl } : {}),
        ...(trailPct !== undefined ? { trailPct } : {}),
      };
      setPositions((prev) => [newPosition, ...prev]);
    } else {
      const newOrder: PendingOrder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: activeSymbol,
        side,
        orderType,
        triggerPrice: parsedTrigger,
        quantity: orderSizing.effectiveQty,
        createdAt: Date.now(),
        ...(tp !== undefined ? { tp } : {}),
        ...(sl !== undefined ? { sl } : {}),
        ...(trailPct !== undefined ? { trailPct } : {}),
      };
      setPendingOrders((prev) => [newOrder, ...prev]);
    }
    if (!isOpen) setIsOpen(true);
  };

  const cancelPendingOrder = (id: string) => {
    setPendingOrders((prev) => prev.filter((order) => order.id !== id));
  };

  const closePosition = (id: string) => {
    const target = positions.find((pos) => pos.id === id);
    if (!target) return;
    const exitPrice =
      priceBySymbol.get(target.symbol) ??
      (target.symbol === activeSymbol && currentPrice > 0 ? currentPrice : target.entryPrice);
    const realizedPnl =
      target.side === 'LONG'
        ? (exitPrice - target.entryPrice) * target.quantity
        : (target.entryPrice - exitPrice) * target.quantity;
    const trade: ClosedTrade = {
      id: target.id,
      symbol: target.symbol,
      side: target.side,
      entryPrice: target.entryPrice,
      exitPrice,
      quantity: target.quantity,
      realizedPnl,
      openedAt: target.openedAt,
      closedAt: Date.now(),
      closeReason: 'MANUAL',
    };
    setClosedTrades((prev) => [...prev, trade]);
    setPositions((prev) => prev.filter((pos) => pos.id !== id));
  };

  const partialClosePosition = (id: string) => {
    const target = positions.find((pos) => pos.id === id);
    if (!target) return;
    const halfQty = Number((target.quantity / 2).toFixed(4));
    if (halfQty <= 0) return;
    const remainingQty = Number((target.quantity - halfQty).toFixed(4));
    const exitPrice =
      priceBySymbol.get(target.symbol) ??
      (target.symbol === activeSymbol && currentPrice > 0 ? currentPrice : target.entryPrice);
    const realizedPnl =
      target.side === 'LONG'
        ? (exitPrice - target.entryPrice) * halfQty
        : (target.entryPrice - exitPrice) * halfQty;
    const now = Date.now();
    const trade: ClosedTrade = {
      id: `${target.id}-part-${now}`,
      symbol: target.symbol,
      side: target.side,
      entryPrice: target.entryPrice,
      exitPrice,
      quantity: halfQty,
      realizedPnl,
      openedAt: target.openedAt,
      closedAt: now,
      closeReason: 'MANUAL',
    };
    setClosedTrades((prev) => [...prev, trade]);
    if (remainingQty <= 0) {
      setPositions((prev) => prev.filter((pos) => pos.id !== id));
    } else {
      setPositions((prev) =>
        prev.map((pos) => (pos.id === id ? { ...pos, quantity: remainingQty } : pos)),
      );
    }
  };

  const moveStopToBreakeven = (id: string) => {
    setPositions((prev) =>
      prev.map((pos) => (pos.id === id ? { ...pos, sl: pos.entryPrice } : pos)),
    );
  };

  const resetPositions = () => {
    setPositions([]);
  };

  const reversePosition = (id: string) => {
    const target = positions.find((pos) => pos.id === id);
    if (!target) return;
    const now = Date.now();
    const exitPrice =
      priceBySymbol.get(target.symbol) ??
      (target.symbol === activeSymbol && currentPrice > 0 ? currentPrice : target.entryPrice);
    const realizedPnl =
      target.side === 'LONG'
        ? (exitPrice - target.entryPrice) * target.quantity
        : (target.entryPrice - exitPrice) * target.quantity;
    const trade: ClosedTrade = {
      id: target.id,
      symbol: target.symbol,
      side: target.side,
      entryPrice: target.entryPrice,
      exitPrice,
      quantity: target.quantity,
      realizedPnl,
      openedAt: target.openedAt,
      closedAt: now,
      closeReason: 'MANUAL',
    };
    const reversed: PaperPosition = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      symbol: target.symbol,
      side: target.side === 'LONG' ? 'SHORT' : 'LONG',
      entryPrice: exitPrice,
      quantity: target.quantity,
      openedAt: now,
    };
    setClosedTrades((prev) => [...prev, trade]);
    setPositions((prev) => prev.map((pos) => (pos.id === id ? reversed : pos)));
  };

  const closeByPnl = (winners: boolean) => {
    if (positions.length === 0) return;
    const now = Date.now();
    const tradesToClose: ClosedTrade[] = [];
    const remaining: PaperPosition[] = [];

    for (const pos of positions) {
      const exitPrice =
        priceBySymbol.get(pos.symbol) ??
        (pos.symbol === activeSymbol && currentPrice > 0 ? currentPrice : pos.entryPrice);
      const realizedPnl =
        pos.side === 'LONG'
          ? (exitPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitPrice) * pos.quantity;
      const matches = winners ? realizedPnl > 0 : realizedPnl < 0;
      if (matches) {
        tradesToClose.push({
          id: pos.id,
          symbol: pos.symbol,
          side: pos.side,
          entryPrice: pos.entryPrice,
          exitPrice,
          quantity: pos.quantity,
          realizedPnl,
          openedAt: pos.openedAt,
          closedAt: now,
          closeReason: 'MANUAL',
        });
      } else {
        remaining.push(pos);
      }
    }

    if (tradesToClose.length === 0) return;
    setClosedTrades((prev) => [...prev, ...tradesToClose]);
    setPositions(remaining);
  };

  const flattenAllPositions = () => {
    if (positions.length === 0) return;
    const now = Date.now();
    const trades: ClosedTrade[] = positions.map((pos) => {
      const exitPrice =
        priceBySymbol.get(pos.symbol) ??
        (pos.symbol === activeSymbol && currentPrice > 0 ? currentPrice : pos.entryPrice);
      const realizedPnl =
        pos.side === 'LONG'
          ? (exitPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitPrice) * pos.quantity;
      return {
        id: pos.id,
        symbol: pos.symbol,
        side: pos.side,
        entryPrice: pos.entryPrice,
        exitPrice,
        quantity: pos.quantity,
        realizedPnl,
        openedAt: pos.openedAt,
        closedAt: now,
        closeReason: 'MANUAL',
      };
    });
    setClosedTrades((prev) => [...prev, ...trades]);
    setPositions([]);
  };

  // Auto-close positions when live price crosses TP or SL, and ratchet trailing stops
  useEffect(() => {
    if (positions.length === 0) return;

    const triggered: ClosedTrade[] = [];
    const remaining: PaperPosition[] = [];
    let slUpdated = false;

    for (const pos of positions) {
      const livePrice =
        pos.symbol === activeSymbol && Number.isFinite(currentPrice) && currentPrice > 0
          ? currentPrice
          : priceBySymbol.get(pos.symbol);

      if (livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) {
        remaining.push(pos);
        continue;
      }

      let effectiveSl = pos.sl;
      if (pos.trailPct !== undefined && pos.trailPct > 0) {
        const candidateSl =
          pos.side === 'LONG'
            ? livePrice * (1 - pos.trailPct / 100)
            : livePrice * (1 + pos.trailPct / 100);
        const ratchetedSl =
          effectiveSl !== undefined
            ? pos.side === 'LONG'
              ? Math.max(effectiveSl, candidateSl)
              : Math.min(effectiveSl, candidateSl)
            : candidateSl;
        if (effectiveSl === undefined || Math.abs(ratchetedSl - effectiveSl) > 1e-12) {
          effectiveSl = ratchetedSl;
          slUpdated = true;
        }
      }

      let closeReason: CloseReason | null = null;
      if (pos.side === 'LONG') {
        if (pos.tp !== undefined && livePrice >= pos.tp) {
          closeReason = 'TP';
        } else if (effectiveSl !== undefined && livePrice <= effectiveSl) {
          closeReason = 'SL';
        }
      } else {
        if (pos.tp !== undefined && livePrice <= pos.tp) {
          closeReason = 'TP';
        } else if (effectiveSl !== undefined && livePrice >= effectiveSl) {
          closeReason = 'SL';
        }
      }

      if (closeReason !== null) {
        const realizedPnl =
          pos.side === 'LONG'
            ? (livePrice - pos.entryPrice) * pos.quantity
            : (pos.entryPrice - livePrice) * pos.quantity;
        triggered.push({
          id: pos.id,
          symbol: pos.symbol,
          side: pos.side,
          entryPrice: pos.entryPrice,
          exitPrice: livePrice,
          quantity: pos.quantity,
          realizedPnl,
          openedAt: pos.openedAt,
          closedAt: Date.now(),
          closeReason,
        });
      } else {
        remaining.push(effectiveSl !== pos.sl ? { ...pos, sl: effectiveSl } : pos);
      }
    }

    if (triggered.length > 0 || slUpdated) {
      const timer = setTimeout(() => {
        setPositions(remaining);
        if (triggered.length > 0) {
          setClosedTrades((prev) => [...prev, ...triggered]);
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [positions, activeSymbol, currentPrice, priceBySymbol]);

  // Auto-fill pending LIMIT and STOP orders when live price crosses triggerPrice
  useEffect(() => {
    if (pendingOrders.length === 0) return;

    const filledPositions: PaperPosition[] = [];
    const remainingOrders: PendingOrder[] = [];

    for (const order of pendingOrders) {
      const livePrice =
        order.symbol === activeSymbol && Number.isFinite(currentPrice) && currentPrice > 0
          ? currentPrice
          : priceBySymbol.get(order.symbol);

      if (livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) {
        remainingOrders.push(order);
        continue;
      }

      const shouldFill =
        order.orderType === 'LIMIT'
          ? order.side === 'LONG'
            ? livePrice <= order.triggerPrice
            : livePrice >= order.triggerPrice
          : order.side === 'LONG'
            ? livePrice >= order.triggerPrice
            : livePrice <= order.triggerPrice;

      if (shouldFill) {
        const initialSl =
          order.sl !== undefined
            ? order.sl
            : order.trailPct !== undefined
              ? order.side === 'LONG'
                ? livePrice * (1 - order.trailPct / 100)
                : livePrice * (1 + order.trailPct / 100)
              : undefined;
        filledPositions.push({
          id: order.id,
          symbol: order.symbol,
          side: order.side,
          entryPrice: livePrice,
          quantity: order.quantity,
          openedAt: Date.now(),
          ...(order.tp !== undefined ? { tp: order.tp } : {}),
          ...(initialSl !== undefined ? { sl: initialSl } : {}),
          ...(order.trailPct !== undefined ? { trailPct: order.trailPct } : {}),
        });
      } else {
        remainingOrders.push(order);
      }
    }

    if (filledPositions.length > 0) {
      const timer = setTimeout(() => {
        setPendingOrders(remainingOrders);
        setPositions((prev) => [...filledPositions, ...prev]);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [pendingOrders, activeSymbol, currentPrice, priceBySymbol]);

  // Simulated 10-level DOM ladder around currentPrice
  const domLevels = useMemo(() => {
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      return { asks: [], bids: [], maxSize: 1, spread: 0 };
    }
    const tick = currentPrice < 10 ? 0.001 : currentPrice < 100 ? 0.05 : currentPrice < 1000 ? 0.25 : 1.0;
    const asks: Array<{ price: number; size: number; total: number }> = [];
    const bids: Array<{ price: number; size: number; total: number }> = [];

    let askCum = 0;
    for (let i = 1; i <= 10; i++) {
      const price = currentPrice + i * tick;
      const seed = Math.abs(Math.sin(price * 12.9898 + i * 78.233));
      const size = Math.max(0.5, Number((0.5 + seed * 14).toFixed(2)));
      askCum += size;
      asks.push({ price, size, total: Number(askCum.toFixed(2)) });
    }

    let bidCum = 0;
    for (let i = 1; i <= 10; i++) {
      const price = Math.max(0.0001, currentPrice - i * tick);
      const seed = Math.abs(Math.cos(price * 9.137 + i * 43.17));
      const size = Math.max(0.5, Number((0.5 + seed * 14).toFixed(2)));
      bidCum += size;
      bids.push({ price, size, total: Number(bidCum.toFixed(2)) });
    }

    const maxSize = Math.max(...asks.map((a) => a.size), ...bids.map((b) => b.size), 1);
    const spread = asks[0].price - bids[0].price;

    return {
      asks: asks.reverse(), // highest ask at top, lowest ask near spread
      bids,
      maxSize,
      spread,
    };
  }, [currentPrice]);

  // Performance analytics & equity curve from closedTrades
  const analytics = useMemo(() => {
    const totalTrades = closedTrades.length;
    if (totalTrades === 0) {
      return {
        totalTrades: 0,
        winRate: null as number | null,
        profitFactor: null as number | null,
        totalRealizedPnl: 0,
        maxDrawdown: 0,
        maxDrawdownPct: 0,
        bestTrade: null as number | null,
        worstTrade: null as number | null,
        currentStreak: null as { type: 'W' | 'L'; count: number } | null,
        equityPoints: [PAPER_ACCOUNT_BALANCE],
      };
    }

    let wins = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let totalRealizedPnl = 0;
    let bestTrade = -Infinity;
    let worstTrade = Infinity;
    let equity = PAPER_ACCOUNT_BALANCE;
    let peak = PAPER_ACCOUNT_BALANCE;
    let maxDrawdown = 0;
    let maxDrawdownPct = 0;
    const equityPoints: number[] = [PAPER_ACCOUNT_BALANCE];

    for (const trade of closedTrades) {
      totalRealizedPnl += trade.realizedPnl;
      if (trade.realizedPnl > bestTrade) bestTrade = trade.realizedPnl;
      if (trade.realizedPnl < worstTrade) worstTrade = trade.realizedPnl;
      if (trade.realizedPnl > 0) {
        wins += 1;
        grossProfit += trade.realizedPnl;
      } else if (trade.realizedPnl < 0) {
        grossLoss += Math.abs(trade.realizedPnl);
      }

      equity += trade.realizedPnl;
      equityPoints.push(equity);
      if (equity > peak) {
        peak = equity;
      }
      const dd = peak - equity;
      if (dd > maxDrawdown) {
        maxDrawdown = dd;
        maxDrawdownPct = peak > 0 ? (dd / peak) * 100 : 0;
      }
    }

    let currentStreak: { type: 'W' | 'L'; count: number } | null = null;
    for (let i = closedTrades.length - 1; i >= 0; i -= 1) {
      const pnl = closedTrades[i].realizedPnl;
      if (pnl === 0) break;
      const type = pnl > 0 ? 'W' : 'L';
      if (!currentStreak) {
        currentStreak = { type, count: 1 };
      } else if (currentStreak.type === type) {
        currentStreak.count += 1;
      } else {
        break;
      }
    }

    const winRate = (wins / totalTrades) * 100;
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

    return {
      totalTrades,
      winRate,
      profitFactor,
      totalRealizedPnl,
      maxDrawdown,
      maxDrawdownPct,
      bestTrade,
      worstTrade,
      currentStreak,
      equityPoints,
    };
  }, [closedTrades]);

  const totalUnrealizedPnl = useMemo(() => {
    return positions.reduce((sum, pos) => {
      const livePrice = priceBySymbol.get(pos.symbol) ?? pos.entryPrice;
      const pnl =
        pos.side === 'LONG'
          ? (livePrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - livePrice) * pos.quantity;
      return sum + pnl;
    }, 0);
  }, [positions, priceBySymbol]);

  const totalNotional = useMemo(() => {
    return positions.reduce((sum, pos) => {
      const livePrice = priceBySymbol.get(pos.symbol) ?? pos.entryPrice;
      return sum + livePrice * pos.quantity;
    }, 0);
  }, [positions, priceBySymbol]);

  const buyingPower = PAPER_ACCOUNT_BALANCE * leverage;
  const marginUsed = totalNotional / leverage;
  const accountEquity = PAPER_ACCOUNT_BALANCE + analytics.totalRealizedPnl + totalUnrealizedPnl;
  const equityColor = accountEquity >= PAPER_ACCOUNT_BALANCE ? '#26a69a' : '#ef5350';

  const totalColor = totalUnrealizedPnl >= 0 ? '#26a69a' : '#ef5350';

  return (
    <div
      style={{
        borderTop: '1px solid #2a2e39',
        backgroundColor: '#131722',
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: '#181c27',
          border: 'none',
          color: '#d1d4dc',
          cursor: 'pointer',
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>Paper Trading</span>
          {positions.length > 0 && (
            <span
              style={{
                fontSize: 10,
                padding: '1px 5px',
                borderRadius: 999,
                backgroundColor: '#2a2e39',
                color: '#d1d4dc',
                fontWeight: 600,
              }}
            >
              {positions.length}
            </span>
          )}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {positions.length > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: totalColor,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatSignedCurrency(totalUnrealizedPnl)}
            </span>
          )}
          {isOpen ? <ChevronDown size={14} color="#787b86" /> : <ChevronUp size={14} color="#787b86" />}
        </span>
      </button>

      {isOpen && (
        <div
          style={{
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            borderTop: '1px solid #1e222d',
          }}
        >
          {/* Panel Tabs */}
          <div
            role="tablist"
            aria-label="Paper trading views"
            style={{
              display: 'flex',
              gap: 4,
              backgroundColor: '#181c27',
              padding: 3,
              borderRadius: 5,
              border: '1px solid #2a2e39',
            }}
          >
            {(
              [
                { id: 'TRADE', label: 'Trade' },
                { id: 'DOM', label: 'DOM' },
                {
                  id: 'ANALYTICS',
                  label: closedTrades.length > 0 ? `Analytics (${closedTrades.length})` : 'Analytics',
                },
                { id: 'TESTER', label: 'Tester' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '4px 6px',
                    borderRadius: 4,
                    border: 'none',
                    backgroundColor: isActive ? '#2962ff' : 'transparent',
                    color: isActive ? '#ffffff' : '#787b86',
                    fontSize: 11,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    textAlign: 'center',
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'TRADE' && (
            <>
              {/* Order Ticket */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                fontSize: 11,
                color: '#787b86',
              }}
            >
              <span>
                Ticket: <strong style={{ color: '#d1d4dc' }}>{activeSymbol}</strong>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div
                  role="group"
                  aria-label="Leverage"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: 1,
                  }}
                >
                  {PAPER_LEVERAGE_OPTIONS.map((opt) => {
                    const isSelected = leverage === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setLeverage(opt)}
                        aria-pressed={isSelected}
                        style={{
                          padding: '1px 4px',
                          borderRadius: 3,
                          border: 'none',
                          backgroundColor: isSelected ? '#2962ff' : 'transparent',
                          color: isSelected ? '#ffffff' : '#787b86',
                          fontSize: 10,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt}x
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontVariantNumeric: 'tabular-nums', color: '#d1d4dc' }}>
                  {currentPrice > 0 ? `@ ${formatPrice(currentPrice)}` : 'No price'}
                </span>
              </div>
            </div>

            {/* Account Summary Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 8px',
                backgroundColor: '#181c27',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                fontSize: 10,
                color: '#787b86',
              }}
            >
              <span>
                Equity:{' '}
                <strong style={{ color: equityColor, fontVariantNumeric: 'tabular-nums' }}>
                  ${accountEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span>
                Buying Power:{' '}
                <strong style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                  ${buyingPower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span>
                Margin Used:{' '}
                <strong style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                  ${marginUsed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
              {(['MARKET', 'LIMIT', 'STOP'] as const).map((type) => {
                const isActive = orderType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrderType(type)}
                    style={{
                      padding: '4px 6px',
                      borderRadius: 4,
                      border: `1px solid ${isActive ? '#2962ff' : '#2a2e39'}`,
                      backgroundColor: isActive ? 'rgba(41, 98, 255, 0.16)' : '#1e222d',
                      color: isActive ? '#d1d4dc' : '#787b86',
                      fontSize: 10,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {type}
                  </button>
                );
              })}
            </div>

            {orderType !== 'MARKET' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label
                  htmlFor="paper-trigger-input"
                  style={{ fontSize: 11, color: '#787b86', flexShrink: 0 }}
                >
                  Trigger Price
                </label>
                <input
                  id="paper-trigger-input"
                  type="number"
                  min="0"
                  step="any"
                  placeholder={currentPrice > 0 ? formatPrice(currentPrice) : '0.00'}
                  value={triggerPriceInput}
                  onChange={(e) => setTriggerPriceInput(e.target.value)}
                  aria-label="Trigger price"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 28,
                    boxSizing: 'border-box',
                    backgroundColor: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: '#d1d4dc',
                    fontSize: 12,
                    padding: '4px 8px',
                    fontVariantNumeric: 'tabular-nums',
                    outline: 'none',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 10, color: '#787b86', marginRight: 'auto' }}>Size</span>
                {(['QTY', 'RISK_PCT', 'RISK_USD'] as SizingMode[]).map((mode) => {
                  const isActive = sizingMode === mode;
                  const label = mode === 'QTY' ? 'Qty' : mode === 'RISK_PCT' ? 'Risk %' : 'Risk $';
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setSizingMode(mode);
                        if (mode === 'RISK_PCT' && (orderRiskInput === '100' || orderRiskInput === '')) {
                          setOrderRiskInput('1');
                        } else if (mode === 'RISK_USD' && (orderRiskInput === '1' || orderRiskInput === '')) {
                          setOrderRiskInput('100');
                        }
                      }}
                      style={{
                        padding: '2px 6px',
                        borderRadius: 3,
                        border: `1px solid ${isActive ? '#2962ff' : '#2a2e39'}`,
                        backgroundColor: isActive ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
                        color: isActive ? '#d1d4dc' : '#787b86',
                        fontSize: 10,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label
                  htmlFor="paper-qty-input"
                  style={{ fontSize: 11, color: '#787b86', flexShrink: 0 }}
                >
                  {sizingMode === 'QTY' ? 'Qty' : sizingMode === 'RISK_PCT' ? 'Risk %' : 'Risk $'}
                </label>
                <input
                  id="paper-qty-input"
                  type="number"
                  min="0.0001"
                  step="any"
                  value={sizingMode === 'QTY' ? quantityInput : orderRiskInput}
                  onChange={(e) =>
                    sizingMode === 'QTY'
                      ? setQuantityInput(e.target.value)
                      : setOrderRiskInput(e.target.value)
                  }
                  aria-label={
                    sizingMode === 'QTY'
                      ? 'Order quantity'
                      : sizingMode === 'RISK_PCT'
                        ? 'Order risk percentage'
                        : 'Order risk amount in dollars'
                  }
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 28,
                    boxSizing: 'border-box',
                    backgroundColor: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: '#d1d4dc',
                    fontSize: 12,
                    padding: '4px 8px',
                    fontVariantNumeric: 'tabular-nums',
                    outline: 'none',
                  }}
                />
              </div>

              {sizingMode !== 'QTY' && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 10,
                    color: '#787b86',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <span>Computed Qty</span>
                  <span style={{ color: orderSizing.hasValidQty ? '#d1d4dc' : '#ef5350', fontWeight: 600 }}>
                    {orderSizing.hasValidQty ? orderSizing.effectiveQty.toFixed(4) : 'Set SL to size'}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, color: '#787b86', marginRight: 'auto' }}>Presets</span>
              {[
                { label: '1% / 2%', slPct: 0.01, rr: 2 },
                { label: '2% / 4%', slPct: 0.02, rr: 2 },
                { label: '1:2 R:R', slPct: 0, rr: 2 },
                { label: '1:3 R:R', slPct: 0, rr: 3 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={!hasValidOrderRefPrice}
                  onClick={() => applyBracketPreset(preset.slPct, preset.rr)}
                  style={{
                    padding: '2px 5px',
                    borderRadius: 3,
                    border: '1px solid #2a2e39',
                    backgroundColor: '#1e222d',
                    color: hasValidOrderRefPrice ? '#d1d4dc' : '#5d606b',
                    fontSize: 10,
                    cursor: hasValidOrderRefPrice ? 'pointer' : 'not-allowed',
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, fontSize: 10, color: '#787b86' }}>
                <span>Take Profit (opt)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="TP price"
                  value={orderTpInput}
                  onChange={(e) => setOrderTpInput(e.target.value)}
                  aria-label="Take profit price for order"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    height: 28,
                    boxSizing: 'border-box',
                    backgroundColor: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: '#d1d4dc',
                    fontSize: 11,
                    padding: '4px 6px',
                    fontVariantNumeric: 'tabular-nums',
                    outline: 'none',
                  }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, fontSize: 10, color: '#787b86' }}>
                <span>Stop Loss (opt)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="SL price"
                  value={orderSlInput}
                  onChange={(e) => setOrderSlInput(e.target.value)}
                  aria-label="Stop loss price for order"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    height: 28,
                    boxSizing: 'border-box',
                    backgroundColor: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: '#d1d4dc',
                    fontSize: 11,
                    padding: '4px 6px',
                    fontVariantNumeric: 'tabular-nums',
                    outline: 'none',
                  }}
                />
              </label>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 10, color: '#787b86' }}>
              <span>Trailing Stop % (opt)</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="e.g. 1.5"
                value={orderTrailInput}
                onChange={(e) => setOrderTrailInput(e.target.value)}
                aria-label="Trailing stop percentage for order"
                style={{
                  width: 90,
                  height: 28,
                  boxSizing: 'border-box',
                  backgroundColor: '#1e222d',
                  border: '1px solid #2a2e39',
                  borderRadius: 4,
                  color: '#d1d4dc',
                  fontSize: 11,
                  padding: '4px 6px',
                  fontVariantNumeric: 'tabular-nums',
                  outline: 'none',
                }}
              />
            </label>

            {(orderSizing.estRisk !== null || orderSizing.estReward !== null) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 4,
                  padding: '4px 6px',
                  backgroundColor: '#1e222d',
                  border: '1px solid #2a2e39',
                  borderRadius: 4,
                  fontSize: 10,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ color: '#787b86' }}>Est. Risk</span>
                  <span style={{ color: '#ef5350', fontWeight: 600 }}>
                    {orderSizing.estRisk !== null ? `$${orderSizing.estRisk.toFixed(2)}` : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ color: '#787b86' }}>Est. Reward</span>
                  <span style={{ color: '#26a69a', fontWeight: 600 }}>
                    {orderSizing.estReward !== null ? `$${orderSizing.estReward.toFixed(2)}` : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ color: '#787b86' }}>R:R</span>
                  <span style={{ color: '#d1d4dc', fontWeight: 600 }}>
                    {orderSizing.rrRatio !== null ? `1:${orderSizing.rrRatio.toFixed(2)}` : '—'}
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                disabled={!canSubmitOrder}
                onClick={() => placeOrder('LONG')}
                style={{
                  height: 30,
                  minWidth: 0,
                  boxSizing: 'border-box',
                  padding: '6px 8px',
                  borderRadius: 4,
                  border: 'none',
                  backgroundColor: canSubmitOrder ? '#26a69a' : '#1e222d',
                  color: canSubmitOrder ? '#ffffff' : '#5d606b',
                  fontSize: 11,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  cursor: canSubmitOrder ? 'pointer' : 'not-allowed',
                }}
              >
                {orderType === 'MARKET' ? 'Buy Market' : orderType === 'LIMIT' ? 'Buy Limit' : 'Buy Stop'}
              </button>
              <button
                type="button"
                disabled={!canSubmitOrder}
                onClick={() => placeOrder('SHORT')}
                style={{
                  height: 30,
                  minWidth: 0,
                  boxSizing: 'border-box',
                  padding: '6px 8px',
                  borderRadius: 4,
                  border: 'none',
                  backgroundColor: canSubmitOrder ? '#ef5350' : '#1e222d',
                  color: canSubmitOrder ? '#ffffff' : '#5d606b',
                  fontSize: 11,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  cursor: canSubmitOrder ? 'pointer' : 'not-allowed',
                }}
              >
                {orderType === 'MARKET' ? 'Sell Market' : orderType === 'LIMIT' ? 'Sell Limit' : 'Sell Stop'}
              </button>
            </div>
          </div>

          {/* Position Size / R:R Calculator */}
          <div
            style={{
              border: '1px solid #2a2e39',
              borderRadius: 4,
              backgroundColor: '#181c27',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setIsCalcOpen((prev) => !prev)}
              aria-expanded={isCalcOpen}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 8px',
                background: 'transparent',
                border: 'none',
                color: '#d1d4dc',
                cursor: 'pointer',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <span>Position Size / R:R</span>
              {isCalcOpen ? (
                <ChevronDown size={13} color="#787b86" />
              ) : (
                <ChevronUp size={13} color="#787b86" />
              )}
            </button>

            {isCalcOpen && (
              <div
                style={{
                  padding: '8px',
                  borderTop: '1px solid #2a2e39',
                  backgroundColor: '#131722',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: '#787b86' }}>
                    <span>Risk %</span>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={riskPctInput}
                      onChange={(e) => setRiskPctInput(e.target.value)}
                      aria-label="Risk percentage"
                      style={{
                        backgroundColor: '#1e222d',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        fontSize: 11,
                        padding: '4px 6px',
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: '#787b86' }}>
                    <span>Entry Price</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={entryPriceInput}
                      onChange={(e) => setEntryPriceOverride(e.target.value)}
                      aria-label="Entry price"
                      style={{
                        backgroundColor: '#1e222d',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        fontSize: 11,
                        padding: '4px 6px',
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: '#787b86' }}>
                    <span>Stop Loss</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0.00"
                      value={stopLossInput}
                      onChange={(e) => setStopLossInput(e.target.value)}
                      aria-label="Stop loss price"
                      style={{
                        backgroundColor: '#1e222d',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        fontSize: 11,
                        padding: '4px 6px',
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: '#787b86' }}>
                    <span>Take Profit</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0.00"
                      value={takeProfitInput}
                      onChange={(e) => setTakeProfitInput(e.target.value)}
                      aria-label="Take profit price"
                      style={{
                        backgroundColor: '#1e222d',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        fontSize: 11,
                        padding: '4px 6px',
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '4px 8px',
                    padding: '6px 8px',
                    borderRadius: 4,
                    backgroundColor: '#181c27',
                    fontSize: 11,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#787b86' }}>
                    <span>Risk ($)</span>
                    <span style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                      {calcResult.riskAmount !== null ? `$${calcResult.riskAmount.toFixed(2)}` : '--'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#787b86' }}>
                    <span>Rec. Qty</span>
                    <span style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                      {calcResult.recommendedQty !== null
                        ? calcResult.recommendedQty >= 1
                          ? calcResult.recommendedQty.toFixed(2)
                          : calcResult.recommendedQty.toFixed(4)
                        : '--'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#787b86' }}>
                    <span>Reward ($)</span>
                    <span style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                      {calcResult.potentialReward !== null
                        ? `$${calcResult.potentialReward.toFixed(2)}`
                        : '--'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#787b86' }}>
                    <span>R:R Ratio</span>
                    <span style={{ color: rrColor, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      {calcResult.rrRatio !== null ? `1 : ${calcResult.rrRatio.toFixed(2)}` : '--'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={calcResult.recommendedQty === null || calcResult.recommendedQty <= 0}
                  onClick={handleUseCalculatedQty}
                  style={{
                    width: '100%',
                    padding: '5px 8px',
                    borderRadius: 4,
                    border: '1px solid #2a2e39',
                    backgroundColor:
                      calcResult.recommendedQty !== null && calcResult.recommendedQty > 0
                        ? '#2962ff'
                        : '#1e222d',
                    color:
                      calcResult.recommendedQty !== null && calcResult.recommendedQty > 0
                        ? '#ffffff'
                        : '#5d606b',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor:
                      calcResult.recommendedQty !== null && calcResult.recommendedQty > 0
                        ? 'pointer'
                        : 'not-allowed',
                  }}
                >
                  Use Qty
                </button>
              </div>
            )}
          </div>

          {/* Pending Orders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                color: '#787b86',
              }}
            >
              <span>Pending Orders ({pendingOrders.length})</span>
            </div>

            {pendingOrders.length === 0 ? (
              <div
                style={{
                  fontSize: 11,
                  color: '#5d606b',
                  textAlign: 'center',
                  padding: '8px 0',
                }}
              >
                No pending orders
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {pendingOrders.map((order) => {
                  const livePrice =
                    order.symbol === activeSymbol && Number.isFinite(currentPrice) && currentPrice > 0
                      ? currentPrice
                      : priceBySymbol.get(order.symbol);
                  const distancePct =
                    livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0
                      ? ((order.triggerPrice - livePrice) / livePrice) * 100
                      : null;

                  return (
                    <div
                      key={order.id}
                      style={{
                        backgroundColor: '#1e222d',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        padding: '6px 8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                          <span style={{ fontWeight: 600, color: '#d1d4dc' }}>{order.symbol}</span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: order.side === 'LONG' ? '#26a69a' : '#ef5350',
                            }}
                          >
                            {order.side}
                          </span>
                          <span
                            style={{
                              fontSize: 9,
                              fontWeight: 600,
                              color: '#b2b5be',
                              backgroundColor: '#131722',
                              border: '1px solid #2a2e39',
                              borderRadius: 3,
                              padding: '0 4px',
                            }}
                          >
                            {order.orderType}
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 10,
                            color: '#787b86',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <span>Trigger @ {formatPrice(order.triggerPrice)}</span>
                          {distancePct !== null && (
                            <span>
                              ({distancePct >= 0 ? '+' : ''}
                              {distancePct.toFixed(2)}%)
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => cancelPendingOrder(order.id)}
                        aria-label={`Cancel ${order.symbol} ${order.orderType} order`}
                        title="Cancel pending order"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#787b86',
                          cursor: 'pointer',
                          padding: 2,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Open Positions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                color: '#787b86',
              }}
            >
              <span>Open Positions ({positions.length})</span>
              {positions.length > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => closeByPnl(true)}
                    title="Close all profitable positions at market"
                    aria-label="Close winning positions"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'rgba(38, 166, 154, 0.14)',
                      border: '1px solid rgba(38, 166, 154, 0.35)',
                      borderRadius: 3,
                      color: '#26a69a',
                      cursor: 'pointer',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '1px 6px',
                    }}
                  >
                    <span>Close +</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeByPnl(false)}
                    title="Close all losing positions at market"
                    aria-label="Close losing positions"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'rgba(239, 83, 80, 0.14)',
                      border: '1px solid rgba(239, 83, 80, 0.35)',
                      borderRadius: 3,
                      color: '#ef5350',
                      cursor: 'pointer',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '1px 6px',
                    }}
                  >
                    <span>Close -</span>
                  </button>
                  <button
                    type="button"
                    onClick={flattenAllPositions}
                    title="Close all open positions at market"
                    aria-label="Flatten all open positions"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'rgba(239, 83, 80, 0.14)',
                      border: '1px solid rgba(239, 83, 80, 0.35)',
                      borderRadius: 3,
                      color: '#ef5350',
                      cursor: 'pointer',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '1px 6px',
                    }}
                  >
                    <span>Flatten All</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetPositions}
                    title="Reset all paper positions"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'none',
                      border: 'none',
                      color: '#787b86',
                      cursor: 'pointer',
                      fontSize: 11,
                      padding: 0,
                    }}
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                </div>
              )}
            </div>

            {positions.length === 0 ? (
              <div
                style={{
                  fontSize: 11,
                  color: '#5d606b',
                  textAlign: 'center',
                  padding: '8px 0',
                }}
              >
                No open positions
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 170,
                  overflowY: 'auto',
                }}
              >
                {positions.map((pos) => {
                  const livePrice = priceBySymbol.get(pos.symbol) ?? pos.entryPrice;
                  const pnlDollar =
                    pos.side === 'LONG'
                      ? (livePrice - pos.entryPrice) * pos.quantity
                      : (pos.entryPrice - livePrice) * pos.quantity;
                  const costBasis = pos.entryPrice * pos.quantity;
                  const pnlPercent = costBasis > 0 ? (pnlDollar / costBasis) * 100 : 0;
                  const isProfit = pnlDollar >= 0;
                  const pnlColor = isProfit ? '#26a69a' : '#ef5350';
                  const sideColor = pos.side === 'LONG' ? '#26a69a' : '#ef5350';

                  return (
                    <div
                      key={pos.id}
                      style={{
                        backgroundColor: '#181c27',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        padding: '6px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        fontSize: 11,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
              {(['MARKET', 'LIMIT', 'STOP'] as const).map((type) => {
                const isActive = orderType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrderType(type)}
                    style={{
                      padding: '4px 6px',
                      borderRadius: 4,
                      border: `1px solid ${isActive ? '#2962ff' : '#2a2e39'}`,
                      backgroundColor: isActive ? 'rgba(41, 98, 255, 0.16)' : '#1e222d',
                      color: isActive ? '#d1d4dc' : '#787b86',
                      fontSize: 10,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {type}
                  </button>
                );
              })}
            </div>

            {orderType !== 'MARKET' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <label
                  htmlFor="paper-trigger-input"
                  style={{ fontSize: 11, color: '#787b86', flexShrink: 0 }}
                >
                  Trigger Price
                </label>
                <input
                  id="paper-trigger-input"
                  type="number"
                  min="0"
                  step="any"
                  placeholder={currentPrice > 0 ? formatPrice(currentPrice) : '0.00'}
                  value={triggerPriceInput}
                  onChange={(e) => setTriggerPriceInput(e.target.value)}
                  aria-label="Trigger price"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    backgroundColor: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: '#d1d4dc',
                    fontSize: 12,
                    padding: '4px 8px',
                    fontVariantNumeric: 'tabular-nums',
                    outline: 'none',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 600, color: '#d1d4dc' }}>{pos.symbol}</span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: sideColor,
                              backgroundColor:
                                pos.side === 'LONG'
                                  ? 'rgba(38, 166, 154, 0.14)'
                                  : 'rgba(239, 83, 80, 0.14)',
                              padding: '1px 4px',
                              borderRadius: 3,
                            }}
                          >
                            {pos.side}
                          </span>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => partialClosePosition(pos.id)}
                            title="Close 50% of position at market"
                            aria-label={`Close 50% of ${pos.symbol} ${pos.side} position`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              backgroundColor: '#2a2e39',
                              border: 'none',
                              borderRadius: 3,
                              color: '#d1d4dc',
                              fontSize: 10,
                              fontWeight: 600,
                              padding: '2px 5px',
                              cursor: 'pointer',
                            }}
                          >
                            <span>50%</span>
                          </button>
                          <button
                            type="button"
                            disabled={pnlDollar <= 0 || pos.sl === pos.entryPrice}
                            onClick={() => moveStopToBreakeven(pos.id)}
                            title={
                              pos.sl === pos.entryPrice
                                ? 'Stop Loss already at Breakeven'
                                : pnlDollar > 0
                                  ? 'Move Stop Loss to Breakeven'
                                  : 'Position must be in profit to move SL to Breakeven'
                            }
                            aria-label={`Move ${pos.symbol} ${pos.side} stop loss to breakeven`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              backgroundColor: '#2a2e39',
                              border: 'none',
                              borderRadius: 3,
                              color: pnlDollar > 0 && pos.sl !== pos.entryPrice ? '#26a69a' : '#787b86',
                              fontSize: 10,
                              fontWeight: 600,
                              padding: '2px 5px',
                              opacity: pnlDollar > 0 && pos.sl !== pos.entryPrice ? 1 : 0.45,
                              cursor: pnlDollar > 0 && pos.sl !== pos.entryPrice ? 'pointer' : 'not-allowed',
                            }}
                          >
                            <span>BE</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => reversePosition(pos.id)}
                            title="Reverse position at market"
                            aria-label={`Reverse ${pos.symbol} ${pos.side} position`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                              backgroundColor: '#2a2e39',
                              border: 'none',
                              borderRadius: 3,
                              color: '#d1d4dc',
                              fontSize: 10,
                              padding: '2px 5px',
                              cursor: 'pointer',
                            }}
                          >
                            <ArrowLeftRight size={10} />
                            <span>Reverse</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => closePosition(pos.id)}
                            aria-label={`Close ${pos.symbol} ${pos.side} position`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                              backgroundColor: '#2a2e39',
                              border: 'none',
                              borderRadius: 3,
                              color: '#d1d4dc',
                              fontSize: 10,
                              padding: '2px 5px',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={10} />
                            <span>Close</span>
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          color: '#787b86',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <span>
                          {pos.quantity} @ {formatPrice(pos.entryPrice)}
                        </span>
                        <span style={{ color: pnlColor, fontWeight: 600 }}>
                          {formatSignedCurrency(pnlDollar)} ({isProfit ? '+' : ''}
                          {pnlPercent.toFixed(2)}%)
                        </span>
                      </div>

                      {(pos.tp !== undefined || pos.sl !== undefined) && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 10,
                            fontVariantNumeric: 'tabular-nums',
                            color: '#787b86',
                          }}
                        >
                          {pos.tp !== undefined && (
                            <span style={{ color: '#26a69a' }}>TP: {formatPrice(pos.tp)}</span>
                          )}
                          {pos.sl !== undefined && (
                            <span style={{ color: '#ef5350' }}>SL: {formatPrice(pos.sl)}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
            </>
          )}

          {activeTab === 'DOM' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  color: '#787b86',
                }}
              >
                <span>
                  DOM: <strong style={{ color: '#d1d4dc' }}>{activeSymbol}</strong>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  Spread: {domLevels.spread > 0 ? formatPrice(domLevels.spread) : '--'}
                </span>
              </div>

              {currentPrice <= 0 ? (
                <div style={{ fontSize: 11, color: '#5d606b', textAlign: 'center', padding: '12px 0' }}>
                  No live price available
                </div>
              ) : (
                <div
                  style={{
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    backgroundColor: '#181c27',
                    overflow: 'hidden',
                    fontSize: 10,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr 1fr',
                      padding: '4px 8px',
                      borderBottom: '1px solid #2a2e39',
                      color: '#787b86',
                      fontWeight: 600,
                    }}
                  >
                    <span>Price</span>
                    <span style={{ textAlign: 'right' }}>Size</span>
                    <span style={{ textAlign: 'right' }}>Total</span>
                  </div>

                  {/* 10 Ask Levels */}
                  <div>
                    {domLevels.asks.map((level) => {
                      const pct = Math.min(100, (level.size / domLevels.maxSize) * 100);
                      return (
                        <div
                          key={`ask-${level.price}`}
                          style={{
                            position: 'relative',
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr 1fr',
                            padding: '2px 8px',
                            color: '#d1d4dc',
                          }}
                        >
                          <div
                            style={{
                              position: 'absolute',
                              top: 0,
                              right: 0,
                              bottom: 0,
                              width: `${pct}%`,
                              backgroundColor: 'rgba(239, 83, 80, 0.14)',
                              pointerEvents: 'none',
                            }}
                          />
                          <span style={{ color: '#ef5350', position: 'relative' }}>
                            {formatPrice(level.price)}
                          </span>
                          <span style={{ textAlign: 'right', position: 'relative' }}>
                            {level.size.toFixed(2)}
                          </span>
                          <span style={{ textAlign: 'right', color: '#787b86', position: 'relative' }}>
                            {level.total.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Mid / Current Price */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px',
                      backgroundColor: '#1e222d',
                      borderTop: '1px solid #2a2e39',
                      borderBottom: '1px solid #2a2e39',
                      fontWeight: 700,
                      color: '#d1d4dc',
                    }}
                  >
                    <span>Last</span>
                    <span>{formatPrice(currentPrice)}</span>
                  </div>

                  {/* 10 Bid Levels */}
                  <div>
                    {domLevels.bids.map((level) => {
                      const pct = Math.min(100, (level.size / domLevels.maxSize) * 100);
                      return (
                        <div
                          key={`bid-${level.price}`}
                          style={{
                            position: 'relative',
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr 1fr',
                            padding: '2px 8px',
                            color: '#d1d4dc',
                          }}
                        >
                          <div
                            style={{
                              position: 'absolute',
                              top: 0,
                              right: 0,
                              bottom: 0,
                              width: `${pct}%`,
                              backgroundColor: 'rgba(38, 166, 154, 0.14)',
                              pointerEvents: 'none',
                            }}
                          />
                          <span style={{ color: '#26a69a', position: 'relative' }}>
                            {formatPrice(level.price)}
                          </span>
                          <span style={{ textAlign: 'right', position: 'relative' }}>
                            {level.size.toFixed(2)}
                          </span>
                          <span style={{ textAlign: 'right', color: '#787b86', position: 'relative' }}>
                            {level.total.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'ANALYTICS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  color: '#787b86',
                }}
              >
                <span>Closed Trades ({analytics.totalTrades})</span>
                {analytics.totalTrades > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => {
                        const headers = [
                          'Symbol',
                          'Side',
                          'Entry',
                          'Exit',
                          'Qty',
                          'Realized PnL',
                          'Close Reason',
                          'Closed At',
                        ];
                        const rows = closedTrades.map((t) => [
                          t.symbol,
                          t.side,
                          formatPrice(t.entryPrice),
                          formatPrice(t.exitPrice),
                          String(t.quantity),
                          t.realizedPnl.toFixed(2),
                          t.closeReason,
                          new Date(t.closedAt).toISOString(),
                        ]);
                        const csv = [headers, ...rows]
                          .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
                          .join('\n');
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = `paper-trades-${new Date().toISOString().slice(0, 10)}.csv`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        URL.revokeObjectURL(url);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#2962ff',
                        cursor: 'pointer',
                        fontSize: 10,
                        fontWeight: 600,
                        padding: 0,
                      }}
                    >
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setClosedTrades([])}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#787b86',
                        cursor: 'pointer',
                        fontSize: 10,
                        padding: 0,
                      }}
                    >
                      Clear History
                    </button>
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Win Rate</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    {analytics.winRate !== null ? `${analytics.winRate.toFixed(1)}%` : '--'}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Profit Factor</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    {analytics.profitFactor === null
                      ? '--'
                      : analytics.profitFactor === Infinity
                        ? '∞'
                        : analytics.profitFactor.toFixed(2)}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Total Realized PnL</div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: analytics.totalRealizedPnl >= 0 ? '#26a69a' : '#ef5350',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatSignedCurrency(analytics.totalRealizedPnl)}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Max Drawdown</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#ef5350', fontVariantNumeric: 'tabular-nums' }}>
                    -${analytics.maxDrawdown.toFixed(2)} ({analytics.maxDrawdownPct.toFixed(1)}%)
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Best Trade</div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color:
                        analytics.bestTrade === null
                          ? '#d1d4dc'
                          : analytics.bestTrade >= 0
                            ? '#26a69a'
                            : '#ef5350',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {analytics.bestTrade !== null ? formatSignedCurrency(analytics.bestTrade) : '--'}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Worst Trade</div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color:
                        analytics.worstTrade === null
                          ? '#d1d4dc'
                          : analytics.worstTrade >= 0
                            ? '#26a69a'
                            : '#ef5350',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {analytics.worstTrade !== null ? formatSignedCurrency(analytics.worstTrade) : '--'}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#181c27',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Current Streak</div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: !analytics.currentStreak
                        ? '#d1d4dc'
                        : analytics.currentStreak.type === 'W'
                          ? '#26a69a'
                          : '#ef5350',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {analytics.currentStreak ? `${analytics.currentStreak.count}${analytics.currentStreak.type}` : '--'}
                  </div>
                </div>
              </div>

              {/* Equity Curve SVG */}
              <div
                style={{
                  backgroundColor: '#181c27',
                  border: '1px solid #2a2e39',
                  borderRadius: 4,
                  padding: '6px 8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 10, color: '#787b86', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Equity Curve</span>
                  <span style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    ${analytics.equityPoints[analytics.equityPoints.length - 1].toFixed(2)}
                  </span>
                </div>
                {(() => {
                  const pts = analytics.equityPoints;
                  const width = 260;
                  const height = 72;
                  const pad = 4;
                  const minVal = Math.min(...pts);
                  const maxVal = Math.max(...pts);
                  const range = maxVal - minVal || 1;
                  const coords = pts.map((val, idx) => {
                    const x =
                      pts.length === 1
                        ? width - pad
                        : pad + (idx / (pts.length - 1)) * (width - pad * 2);
                    const y = height - pad - ((val - minVal) / range) * (height - pad * 2);
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  });
                  const linePoints = pts.length === 1 ? `${pad},${(height / 2).toFixed(1)} ${coords[0]}` : coords.join(' ');
                  const strokeColor = analytics.totalRealizedPnl >= 0 ? '#26a69a' : '#ef5350';

                  return (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      width="100%"
                      height={height}
                      role="img"
                      aria-label="Equity curve chart"
                      style={{ display: 'block' }}
                    >
                      <line
                        x1={pad}
                        y1={height / 2}
                        x2={width - pad}
                        y2={height / 2}
                        stroke="#2a2e39"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                      <polyline
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={1.75}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={linePoints}
                      />
                    </svg>
                  );
                })()}
              </div>

              {closedTrades.length > 0 && (() => {
                const filterTags: Array<'ALL' | 'Breakout' | 'Reversal' | 'Scalp' | 'News'> = [
                  'ALL',
                  'Breakout',
                  'Reversal',
                  'Scalp',
                  'News',
                ];
                const normalizedSearch = journalSearch.trim().toLowerCase();
                const filteredClosedTrades = [...closedTrades]
                  .reverse()
                  .filter(
                    (trade) =>
                      (journalTagFilter === 'ALL' || trade.tag === journalTagFilter) &&
                      (!normalizedSearch || trade.symbol.toLowerCase().includes(normalizedSearch)),
                  );

                return (
                  <div
                    style={{
                      border: '1px solid #2a2e39',
                      borderRadius: 4,
                      backgroundColor: '#181c27',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      maxHeight: 200,
                      overflowY: 'auto',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        flexWrap: 'wrap',
                        paddingBottom: 4,
                        borderBottom: '1px solid rgba(42, 46, 57, 0.6)',
                      }}
                    >
                      {filterTags.map((tag) => {
                        const isActive = journalTagFilter === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setJournalTagFilter(tag)}
                            style={{
                              padding: '2px 7px',
                              borderRadius: 999,
                              border: `1px solid ${isActive ? '#2962ff' : '#2a2e39'}`,
                              backgroundColor: isActive ? 'rgba(41, 98, 255, 0.2)' : '#131722',
                              color: isActive ? '#d1d4dc' : '#787b86',
                              fontSize: 10,
                              fontWeight: isActive ? 600 : 400,
                              cursor: 'pointer',
                            }}
                          >
                            {tag === 'ALL' ? 'All' : tag}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        value={journalSearch}
                        onChange={(e) => setJournalSearch(e.target.value)}
                        placeholder="Filter symbol..."
                        aria-label="Filter closed trades by symbol"
                        style={{
                          marginLeft: 'auto',
                          width: 110,
                          padding: '2px 6px',
                          borderRadius: 4,
                          border: '1px solid #2a2e39',
                          backgroundColor: '#131722',
                          color: '#d1d4dc',
                          fontSize: 10,
                          outline: 'none',
                        }}
                      />
                    </div>
                    {filteredClosedTrades.length === 0 ? (
                      <div style={{ fontSize: 10, color: '#787b86', padding: '6px 0', textAlign: 'center' }}>
                        {normalizedSearch
                          ? `No closed trades matching "${journalSearch.trim()}".`
                          : `No closed trades tagged "${journalTagFilter}".`}
                      </div>
                    ) : (
                      filteredClosedTrades.map((trade) => {
                    const isPositive = trade.realizedPnl >= 0;
                    const tagOptions: Array<'Breakout' | 'Reversal' | 'Scalp' | 'News'> = [
                      'Breakout',
                      'Reversal',
                      'Scalp',
                      'News',
                    ];
                    return (
                      <div
                        key={trade.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '4px 0',
                          borderBottom: '1px solid rgba(42, 46, 57, 0.5)',
                          fontSize: 10,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span style={{ color: '#d1d4dc', fontWeight: 600 }}>{trade.symbol}</span>
                          <span
                            style={{
                              color: trade.side === 'LONG' ? '#26a69a' : '#ef5350',
                              fontWeight: 600,
                            }}
                          >
                            {trade.side}
                          </span>
                          <span style={{ color: isPositive ? '#26a69a' : '#ef5350', fontWeight: 600 }}>
                            {formatSignedCurrency(trade.realizedPnl)}
                          </span>
                        </div>
                        <select
                          aria-label={`Tag for ${trade.symbol} trade`}
                          value={trade.tag ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as '' | 'Breakout' | 'Reversal' | 'Scalp' | 'News';
                            const nextTag = val === '' ? undefined : val;
                            setClosedTrades((prev) =>
                              prev.map((t) => (t.id === trade.id ? { ...t, tag: nextTag } : t)),
                            );
                          }}
                          style={{
                            backgroundColor: trade.tag ? 'rgba(41, 98, 255, 0.16)' : '#131722',
                            color: trade.tag ? '#d1d4dc' : '#787b86',
                            border: `1px solid ${trade.tag ? '#2962ff' : '#2a2e39'}`,
                            borderRadius: 999,
                            padding: '2px 6px',
                            fontSize: 10,
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          <option value="">+ Tag</option>
                          {tagOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      );
                      })
                    )}
                  </div>
                );
              })()}

              {optimizationResults.length > 0 && (
                <div
                  style={{
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    backgroundColor: '#131722',
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#d1d4dc' }}>
                    Optimization Results
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: 10,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      <thead>
                        <tr style={{ color: '#787b86', borderBottom: '1px solid #2a2e39', textAlign: 'left' }}>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Strategy</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Risk %</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Net Profit</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Win Rate</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Profit Factor</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Max DD</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }} />
                        </tr>
                      </thead>
                      <tbody>
                        {optimizationResults.map((row) => {
                          const pfLabel =
                            row.result.profitFactor === null
                              ? '--'
                              : row.result.profitFactor === Infinity
                                ? '∞'
                                : row.result.profitFactor.toFixed(2);
                          return (
                            <tr
                              key={`${row.result.strategy}-${row.riskPct}`}
                              style={{ borderBottom: '1px solid rgba(42, 46, 57, 0.5)', color: '#d1d4dc' }}
                            >
                              <td style={{ padding: '4px 4px', whiteSpace: 'nowrap' }}>
                                {STRATEGY_LABELS[row.result.strategy]}
                              </td>
                              <td style={{ padding: '4px 4px' }}>{row.riskPct}%</td>
                              <td
                                style={{
                                  padding: '4px 4px',
                                  color: row.result.netProfit >= 0 ? '#26a69a' : '#ef5350',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatSignedCurrency(row.result.netProfit)}
                              </td>
                              <td style={{ padding: '4px 4px' }}>
                                {row.result.winRate !== null ? `${row.result.winRate.toFixed(1)}%` : '--'}
                              </td>
                              <td style={{ padding: '4px 4px' }}>{pfLabel}</td>
                              <td style={{ padding: '4px 4px', color: '#ef5350', whiteSpace: 'nowrap' }}>
                                -${row.result.maxDrawdown.toFixed(2)}
                              </td>
                              <td style={{ padding: '4px 4px', textAlign: 'right' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTesterStrategy(row.result.strategy);
                                    setTesterRiskPctInput(String(row.riskPct));
                                    setTesterResult(row.result);
                                  }}
                                  style={{
                                    padding: '2px 6px',
                                    borderRadius: 3,
                                    border: '1px solid #2962ff',
                                    backgroundColor: 'rgba(41, 98, 255, 0.14)',
                                    color: '#d1d4dc',
                                    fontSize: 10,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Apply
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'TESTER' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 11, color: '#787b86', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span>Strategy Preset</span>
                  <select
                    value={testerStrategy}
                    onChange={(e) => setTesterStrategy(e.target.value as StrategyPreset)}
                    style={{
                      backgroundColor: '#131722',
                      border: '1px solid #2a2e39',
                      borderRadius: 4,
                      color: '#d1d4dc',
                      padding: '5px 8px',
                      fontSize: 12,
                      outline: 'none',
                    }}
                  >
                    <option value="SMA_CROSSOVER">SMA Crossover</option>
                    <option value="RSI_MEAN_REVERSION">RSI Mean Reversion</option>
                    <option value="BREAKOUT">Breakout</option>
                  </select>
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <label style={{ fontSize: 11, color: '#787b86', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span>Initial Capital ($)</span>
                    <input
                      type="number"
                      min="100"
                      step="100"
                      value={testerCapitalInput}
                      onChange={(e) => setTesterCapitalInput(e.target.value)}
                      style={{
                        backgroundColor: '#131722',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        padding: '5px 8px',
                        fontSize: 12,
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                  <label style={{ fontSize: 11, color: '#787b86', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span>Risk / Trade (%)</span>
                    <input
                      type="number"
                      min="0.1"
                      max="100"
                      step="0.5"
                      value={testerRiskPctInput}
                      onChange={(e) => setTesterRiskPctInput(e.target.value)}
                      style={{
                        backgroundColor: '#131722',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        color: '#d1d4dc',
                        padding: '5px 8px',
                        fontSize: 12,
                        fontVariantNumeric: 'tabular-nums',
                        outline: 'none',
                      }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => {
                      const capital = Number.parseFloat(testerCapitalInput);
                      const riskPct = Number.parseFloat(testerRiskPctInput);
                      setTesterResult(
                        runStrategyBacktest(
                          activeSymbol,
                          currentPrice,
                          testerStrategy,
                          Number.isFinite(capital) && capital > 0 ? capital : 10000,
                          Number.isFinite(riskPct) && riskPct > 0 ? riskPct : 2,
                        ),
                      );
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 4,
                      border: 'none',
                      backgroundColor: '#2962ff',
                      color: '#ffffff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Run Backtest
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const capital = Number.parseFloat(testerCapitalInput);
                      const safeCapital = Number.isFinite(capital) && capital > 0 ? capital : 10000;
                      const swept = OPTIMIZER_STRATEGIES.flatMap((strategy) =>
                        OPTIMIZER_RISK_LEVELS.map((riskPct) => ({
                          riskPct,
                          result: runStrategyBacktest(activeSymbol, currentPrice, strategy, safeCapital, riskPct),
                        })),
                      ).sort((a, b) => b.result.netProfit - a.result.netProfit);
                      setOptimizationResults(swept);
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 4,
                      border: '1px solid #2962ff',
                      backgroundColor: 'rgba(41, 98, 255, 0.14)',
                      color: '#d1d4dc',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Optimize
                  </button>
                </div>
              </div>

              <div
                style={{
                  fontSize: 10,
                  color: '#787b86',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>
                  {STRATEGY_LABELS[testerResult.strategy]} · {testerResult.symbol}
                </span>
                <span>120 bars</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <div
                  style={{
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                    gridColumn: '1 / -1',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Net Profit</div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: testerResult.netProfit >= 0 ? '#26a69a' : '#ef5350',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatSignedCurrency(testerResult.netProfit)} (
                    {testerResult.netProfitPct >= 0 ? '+' : ''}
                    {testerResult.netProfitPct.toFixed(2)}%)
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Win Rate</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    {testerResult.winRate !== null ? `${testerResult.winRate.toFixed(1)}%` : '--'}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Profit Factor</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    {testerResult.profitFactor === null
                      ? '--'
                      : testerResult.profitFactor === Infinity
                        ? '∞'
                        : testerResult.profitFactor.toFixed(2)}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Max Drawdown</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#ef5350', fontVariantNumeric: 'tabular-nums' }}>
                    -${testerResult.maxDrawdown.toFixed(2)} ({testerResult.maxDrawdownPct.toFixed(1)}%)
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#787b86' }}>Total Trades</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    {testerResult.totalTrades}
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#131722',
                  border: '1px solid #2a2e39',
                  borderRadius: 4,
                  padding: '6px 8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 10, color: '#787b86', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Equity Curve</span>
                  <span style={{ color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
                    ${testerResult.finalEquity.toFixed(2)}
                  </span>
                </div>
                {(() => {
                  const pts = testerResult.equityPoints;
                  const width = 260;
                  const height = 72;
                  const pad = 4;
                  const minVal = Math.min(...pts);
                  const maxVal = Math.max(...pts);
                  const range = maxVal - minVal || 1;
                  const coords = pts.map((val, idx) => {
                    const x =
                      pts.length === 1
                        ? width - pad
                        : pad + (idx / (pts.length - 1)) * (width - pad * 2);
                    const y = height - pad - ((val - minVal) / range) * (height - pad * 2);
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  });
                  const linePoints =
                    pts.length === 1 ? `${pad},${(height / 2).toFixed(1)} ${coords[0]}` : coords.join(' ');
                  const strokeColor = testerResult.netProfit >= 0 ? '#26a69a' : '#ef5350';

                  return (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      width="100%"
                      height={height}
                      role="img"
                      aria-label="Strategy backtest equity curve"
                      style={{ display: 'block' }}
                    >
                      <line
                        x1={pad}
                        y1={height / 2}
                        x2={width - pad}
                        y2={height / 2}
                        stroke="#2a2e39"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                      <polyline
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={1.75}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={linePoints}
                      />
                    </svg>
                  );
                })()}
              </div>

              {closedTrades.length > 0 && (() => {
                const filterTags: Array<'ALL' | 'Breakout' | 'Reversal' | 'Scalp' | 'News'> = [
                  'ALL',
                  'Breakout',
                  'Reversal',
                  'Scalp',
                  'News',
                ];
                const normalizedSearch = journalSearch.trim().toLowerCase();
                const filteredClosedTrades = [...closedTrades]
                  .reverse()
                  .filter(
                    (trade) =>
                      (journalTagFilter === 'ALL' || trade.tag === journalTagFilter) &&
                      (!normalizedSearch || trade.symbol.toLowerCase().includes(normalizedSearch)),
                  );

                return (
                  <div
                    style={{
                      border: '1px solid #2a2e39',
                      borderRadius: 4,
                      backgroundColor: '#181c27',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      maxHeight: 200,
                      overflowY: 'auto',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        flexWrap: 'wrap',
                        paddingBottom: 4,
                        borderBottom: '1px solid rgba(42, 46, 57, 0.6)',
                      }}
                    >
                      {filterTags.map((tag) => {
                        const isActive = journalTagFilter === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setJournalTagFilter(tag)}
                            style={{
                              padding: '2px 7px',
                              borderRadius: 999,
                              border: `1px solid ${isActive ? '#2962ff' : '#2a2e39'}`,
                              backgroundColor: isActive ? 'rgba(41, 98, 255, 0.2)' : '#131722',
                              color: isActive ? '#d1d4dc' : '#787b86',
                              fontSize: 10,
                              fontWeight: isActive ? 600 : 400,
                              cursor: 'pointer',
                            }}
                          >
                            {tag === 'ALL' ? 'All' : tag}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        value={journalSearch}
                        onChange={(e) => setJournalSearch(e.target.value)}
                        placeholder="Filter symbol..."
                        aria-label="Filter closed trades by symbol"
                        style={{
                          marginLeft: 'auto',
                          width: 110,
                          padding: '2px 6px',
                          borderRadius: 4,
                          border: '1px solid #2a2e39',
                          backgroundColor: '#131722',
                          color: '#d1d4dc',
                          fontSize: 10,
                          outline: 'none',
                        }}
                      />
                    </div>
                    {filteredClosedTrades.length === 0 ? (
                      <div style={{ fontSize: 10, color: '#787b86', padding: '6px 0', textAlign: 'center' }}>
                        {normalizedSearch
                          ? `No closed trades matching "${journalSearch.trim()}".`
                          : `No closed trades tagged "${journalTagFilter}".`}
                      </div>
                    ) : (
                      filteredClosedTrades.map((trade) => {
                    const isPositive = trade.realizedPnl >= 0;
                    const tagOptions: Array<'Breakout' | 'Reversal' | 'Scalp' | 'News'> = [
                      'Breakout',
                      'Reversal',
                      'Scalp',
                      'News',
                    ];
                    return (
                      <div
                        key={trade.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '4px 0',
                          borderBottom: '1px solid rgba(42, 46, 57, 0.5)',
                          fontSize: 10,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span style={{ color: '#d1d4dc', fontWeight: 600 }}>{trade.symbol}</span>
                          <span
                            style={{
                              color: trade.side === 'LONG' ? '#26a69a' : '#ef5350',
                              fontWeight: 600,
                            }}
                          >
                            {trade.side}
                          </span>
                          <span style={{ color: isPositive ? '#26a69a' : '#ef5350', fontWeight: 600 }}>
                            {formatSignedCurrency(trade.realizedPnl)}
                          </span>
                        </div>
                        <select
                          aria-label={`Tag for ${trade.symbol} trade`}
                          value={trade.tag ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as '' | 'Breakout' | 'Reversal' | 'Scalp' | 'News';
                            const nextTag = val === '' ? undefined : val;
                            setClosedTrades((prev) =>
                              prev.map((t) => (t.id === trade.id ? { ...t, tag: nextTag } : t)),
                            );
                          }}
                          style={{
                            backgroundColor: trade.tag ? 'rgba(41, 98, 255, 0.16)' : '#131722',
                            color: trade.tag ? '#d1d4dc' : '#787b86',
                            border: `1px solid ${trade.tag ? '#2962ff' : '#2a2e39'}`,
                            borderRadius: 999,
                            padding: '2px 6px',
                            fontSize: 10,
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          <option value="">+ Tag</option>
                          {tagOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      );
                      })
                    )}
                  </div>
                );
              })()}

              {optimizationResults.length > 0 && (
                <div
                  style={{
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    backgroundColor: '#131722',
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#d1d4dc' }}>
                    Optimization Results
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: 10,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      <thead>
                        <tr style={{ color: '#787b86', borderBottom: '1px solid #2a2e39', textAlign: 'left' }}>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Strategy</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Risk %</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Net Profit</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Win Rate</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Profit Factor</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }}>Max DD</th>
                          <th style={{ padding: '4px 4px', fontWeight: 600 }} />
                        </tr>
                      </thead>
                      <tbody>
                        {optimizationResults.map((row) => {
                          const pfLabel =
                            row.result.profitFactor === null
                              ? '--'
                              : row.result.profitFactor === Infinity
                                ? '∞'
                                : row.result.profitFactor.toFixed(2);
                          return (
                            <tr
                              key={`${row.result.strategy}-${row.riskPct}`}
                              style={{ borderBottom: '1px solid rgba(42, 46, 57, 0.5)', color: '#d1d4dc' }}
                            >
                              <td style={{ padding: '4px 4px', whiteSpace: 'nowrap' }}>
                                {STRATEGY_LABELS[row.result.strategy]}
                              </td>
                              <td style={{ padding: '4px 4px' }}>{row.riskPct}%</td>
                              <td
                                style={{
                                  padding: '4px 4px',
                                  color: row.result.netProfit >= 0 ? '#26a69a' : '#ef5350',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatSignedCurrency(row.result.netProfit)}
                              </td>
                              <td style={{ padding: '4px 4px' }}>
                                {row.result.winRate !== null ? `${row.result.winRate.toFixed(1)}%` : '--'}
                              </td>
                              <td style={{ padding: '4px 4px' }}>{pfLabel}</td>
                              <td style={{ padding: '4px 4px', color: '#ef5350', whiteSpace: 'nowrap' }}>
                                -${row.result.maxDrawdown.toFixed(2)}
                              </td>
                              <td style={{ padding: '4px 4px', textAlign: 'right' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTesterStrategy(row.result.strategy);
                                    setTesterRiskPctInput(String(row.riskPct));
                                    setTesterResult(row.result);
                                  }}
                                  style={{
                                    padding: '2px 6px',
                                    borderRadius: 3,
                                    border: '1px solid #2962ff',
                                    backgroundColor: 'rgba(41, 98, 255, 0.14)',
                                    color: '#d1d4dc',
                                    fontSize: 10,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Apply
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
