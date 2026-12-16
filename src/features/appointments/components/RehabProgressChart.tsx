import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  getPatientRecoveryTrend,
  type RecoveryTrendData,
} from '../api/sessionsRepository';

interface RehabProgressChartProps {
  patientId: string;
  refreshTrigger?: number;
}

const CHART_HEIGHT = 185;
const PAD_X = 22;
const PAD_Y = 26;

/**
 * Recovery Trend SVG area chart displayed below Sessions (matches web RehabProgressChart).
 */
export default function RehabProgressChart({
  patientId,
  refreshTrigger = 0,
}: RehabProgressChartProps) {
  const [trendData, setTrendData] = useState<RecoveryTrendData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(300);

  useEffect(() => {
    if (!patientId) return;
    let isMounted = true;
    setIsLoading(true);
    setSelectedIdx(null);

    getPatientRecoveryTrend(patientId)
      .then(data => {
        if (isMounted) {
          setTrendData(data);
          setError(null);
        }
      })
      .catch(() => {
        if (isMounted) {
          setError('Failed to load trend data.');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [patientId, refreshTrigger]);

  const dataPoints = useMemo(() => {
    if (!trendData?.series) return [];
    return trendData.series.map(s => ({
      id: s.session_id,
      date: new Date(s.date),
      rawDate: s.date,
      score: s.score,
    }));
  }, [trendData]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setChartWidth(w);
  };

  if (isLoading) {
    return (
      <View style={styles.card}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color="#007B8E" />
        </View>
      </View>
    );
  }

  if (error || dataPoints.length < 2) {
    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.cardTitle}>Recovery Trend</Text>
          <MaterialCommunityIcons name="chart-line" size={18} color="#CBD5E1" />
        </View>
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            {error ||
              'At least two evaluated sessions are needed to generate a trend analysis.'}
          </Text>
        </View>
      </View>
    );
  }

  const currentScore =
    trendData?.current_score ?? dataPoints[dataPoints.length - 1].score;
  const scoreChange = trendData?.change?.net_change ?? 0;
  const percentChange = trendData?.change?.percentage_change ?? 0;
  const isPositive = scoreChange >= 0;
  const themeColor = isPositive ? '#10B981' : '#EF4444';
  const gradientId = isPositive ? 'trendGradGreen' : 'trendGradRed';

  const minScore = Math.min(...dataPoints.map(d => d.score));
  const maxScore = Math.max(...dataPoints.map(d => d.score));
  const range = Math.max(maxScore - minScore, 10);
  const yMin = Math.max(0, minScore - range * 0.1);
  const yMax = Math.min(100, maxScore + range * 0.1);

  const plotW = Math.max(chartWidth - PAD_X * 2, 100);
  const plotH = CHART_HEIGHT - PAD_Y * 2;
  const xFor = (i: number) =>
    PAD_X + (i / Math.max(dataPoints.length - 1, 1)) * plotW;
  const yFor = (score: number) =>
    PAD_Y + plotH - ((score - yMin) / Math.max(yMax - yMin, 1)) * plotH;

  const linePath = dataPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i)} ${yFor(p.score)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xFor(dataPoints.length - 1)} ${
    CHART_HEIGHT - PAD_Y
  } L ${PAD_X} ${CHART_HEIGHT - PAD_Y} Z`;

  const activePoint =
    selectedIdx !== null && dataPoints[selectedIdx]
      ? dataPoints[selectedIdx]
      : null;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.cardTitle}>Overall Recovery</Text>
          <View style={styles.scoreHeadlineRow}>
            <Text style={styles.currentScore}>{currentScore}</Text>
            {trendData?.change ? (
              <View style={styles.deltaRow}>
                <MaterialCommunityIcons
                  name={isPositive ? 'arrow-up' : 'arrow-down'}
                  size={13}
                  color={themeColor}
                />
                <Text style={[styles.deltaText, {color: themeColor}]}>
                  {Math.abs(scoreChange)} ({Math.abs(percentChange)}%)
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <MaterialCommunityIcons name="chart-line" size={18} color="#CBD5E1" />
      </View>

      {activePoint ? (
        <View style={styles.tooltipBanner}>
          <Text style={styles.tooltipDate}>
            {activePoint.date.toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>
          <Text style={[styles.tooltipScore, {color: themeColor}]}>
            Score: {activePoint.score}
          </Text>
        </View>
      ) : null}

      <View style={styles.chartWrap} onLayout={handleLayout}>
        <Svg width={chartWidth} height={CHART_HEIGHT}>
          <Defs>
            <LinearGradient id="trendGradGreen" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#10B981" stopOpacity={0.35} />
              <Stop offset="100%" stopColor="#10B981" stopOpacity={0.0} />
            </LinearGradient>
            <LinearGradient id="trendGradRed" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#EF4444" stopOpacity={0.35} />
              <Stop offset="100%" stopColor="#EF4444" stopOpacity={0.0} />
            </LinearGradient>
          </Defs>

          <Line
            x1={PAD_X}
            y1={CHART_HEIGHT - PAD_Y}
            x2={chartWidth - PAD_X}
            y2={CHART_HEIGHT - PAD_Y}
            stroke="#CBD5E1"
            strokeWidth={1}
          />
          <Path d={areaPath} fill={`url(#${gradientId})`} />
          <Path
            d={linePath}
            fill="none"
            stroke={themeColor}
            strokeWidth={3}
            strokeLinejoin="round"
          />

          {dataPoints.map((p, i) => {
            const cx = xFor(i);
            const cy = yFor(p.score);
            const isSel = selectedIdx === i;
            const showDate =
              dataPoints.length <= 6 ||
              i === 0 ||
              i === dataPoints.length - 1 ||
              i % Math.ceil(dataPoints.length / 4) === 0;
            return (
              <G key={p.id || String(i)}>
                {showDate ? (
                  <SvgText
                    x={cx}
                    y={CHART_HEIGHT - 8}
                    fontSize={10}
                    fill="#64748B"
                    textAnchor="middle">
                    {p.date.toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </SvgText>
                ) : null}
                {isSel ? (
                  <Line
                    x1={cx}
                    y1={PAD_Y - 8}
                    x2={cx}
                    y2={CHART_HEIGHT - PAD_Y}
                    stroke="#94A3B8"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                ) : null}
                <Circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 6 : 4}
                  fill={themeColor}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </G>
            );
          })}
        </Svg>

        {/* Tap targets overlaid cleanly per point */}
        <View style={styles.touchLayer}>
          {dataPoints.map((p, i) => {
            const segW = plotW / dataPoints.length;
            const left = xFor(i) - segW / 2;
            return (
              <TouchableOpacity
                key={`tap-${p.id || i}`}
                style={[
                  styles.touchTarget,
                  {
                    left: Math.max(0, left),
                    width: Math.max(segW, 24),
                  },
                ]}
                activeOpacity={1}
                onPress={() => setSelectedIdx(selectedIdx === i ? null : i)}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  scoreHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 4,
  },
  currentScore: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  deltaText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tooltipBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tooltipDate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  tooltipScore: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  chartWrap: {
    position: 'relative',
    width: '100%',
    height: CHART_HEIGHT,
  },
  touchLayer: {
    ...StyleSheet.absoluteFill,
  },
  touchTarget: {
    position: 'absolute',
    top: 0,
    height: CHART_HEIGHT,
  },
});

