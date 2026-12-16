import React, {useState} from 'react';
import {LayoutChangeEvent, StyleSheet, View} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {TimeSeriesPoint} from '../api/analyticsRepository';

interface Props {
  data: TimeSeriesPoint[];
  strokeColor?: string;
  gradientId: string;
  height?: number;
  showYAxis?: boolean;
  showXAxis?: boolean;
}

export default function SparklineAreaChart({
  data,
  strokeColor = '#10B981',
  gradientId,
  height = 110,
  showYAxis = true,
  showXAxis = true,
}: Props) {
  const [containerWidth, setContainerWidth] = useState<number>(320);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - containerWidth) > 2) {
      setContainerWidth(w);
    }
  };

  if (!data || data.length === 0) {
    return null;
  }

  // Margins
  const marginLeft = 10;
  const marginRight = showYAxis ? 34 : 10;
  const marginTop = 12;
  const marginBottom = showXAxis ? 20 : 6;

  const plotWidth = Math.max(containerWidth - marginLeft - marginRight, 40);
  const plotHeight = Math.max(height - marginTop - marginBottom, 30);
  const bottomY = marginTop + plotHeight;

  // Single point handling
  if (data.length === 1) {
    const d = data[0];
    return (
      <View style={styles.chartWrapper} onLayout={onLayout}>
        <Svg width={containerWidth} height={height}>
          <Line
            x1={marginLeft}
            y1={marginTop + plotHeight / 2}
            x2={marginLeft + plotWidth}
            y2={marginTop + plotHeight / 2}
            stroke="rgba(255, 255, 255, 0.15)"
            strokeDasharray="4 4"
          />
          <Circle
            cx={marginLeft + plotWidth / 2}
            cy={marginTop + plotHeight / 2}
            r={4}
            fill={strokeColor}
          />
          {showXAxis && (
            <SvgText
              x={marginLeft + plotWidth / 2}
              y={bottomY + 14}
              fontSize="10"
              fill="#8E8E93"
              textAnchor="middle">
              {d.name}
            </SvgText>
          )}
        </Svg>
      </View>
    );
  }

  // Calculate min & max values
  const vals = data.map(d => d.val);
  let min = Math.min(...vals);
  let max = Math.max(...vals);

  if (min === max) {
    if (min === 0) {
      max = 4;
    } else {
      min = Math.max(0, min - 2);
      max = max + 2;
    }
  } else {
    const pad = (max - min) * 0.12;
    min = Math.max(0, min - pad);
    max = max + pad;
  }

  // Calculate coordinate points
  const points = data.map((d, i) => {
    const x = marginLeft + (i / (data.length - 1)) * plotWidth;
    const y =
      marginTop + plotHeight - ((d.val - min) / (max - min)) * plotHeight;
    return {x, y, name: d.name, val: d.val};
  });

  // Calculate smooth Bezier curve
  let pathD = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cp1x = (p0.x + (p1.x - p0.x) / 2).toFixed(1);
    const cp1y = p0.y.toFixed(1);
    const cp2x = (p0.x + (p1.x - p0.x) / 2).toFixed(1);
    const cp2y = p1.y.toFixed(1);
    pathD += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x.toFixed(
      1,
    )} ${p1.y.toFixed(1)}`;
  }

  const lastPoint = points[points.length - 1];
  const firstPoint = points[0];
  const areaD = `${pathD} L ${lastPoint.x.toFixed(1)} ${bottomY.toFixed(
    1,
  )} L ${firstPoint.x.toFixed(1)} ${bottomY.toFixed(1)} Z`;

  // Gridlines positions
  const midY = marginTop + plotHeight / 2;

  // X-Axis labels selection (first, mid, last)
  const xAxisIndices: number[] = [0];
  if (data.length > 2) {
    xAxisIndices.push(Math.floor(data.length / 2));
  }
  xAxisIndices.push(data.length - 1);

  return (
    <View style={styles.chartWrapper} onLayout={onLayout}>
      <Svg width={containerWidth} height={height}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.5" />
            <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </LinearGradient>
        </Defs>

        {/* Horizontal Gridlines */}
        <Line
          x1={marginLeft}
          y1={marginTop}
          x2={marginLeft + plotWidth}
          y2={marginTop}
          stroke="rgba(255, 255, 255, 0.1)"
          strokeDasharray="4 4"
        />
        <Line
          x1={marginLeft}
          y1={midY}
          x2={marginLeft + plotWidth}
          y2={midY}
          stroke="rgba(255, 255, 255, 0.1)"
          strokeDasharray="4 4"
        />
        <Line
          x1={marginLeft}
          y1={bottomY}
          x2={marginLeft + plotWidth}
          y2={bottomY}
          stroke="rgba(255, 255, 255, 0.18)"
        />

        {/* Gradient Area Fill */}
        <Path d={areaD} fill={`url(#${gradientId})`} />

        {/* Main Trend Line */}
        <Path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Y-Axis Labels (Right-aligned) */}
        {showYAxis && (
          <>
            <SvgText
              x={containerWidth - 6}
              y={marginTop + 8}
              fontSize="10"
              fill="#8E8E93"
              textAnchor="end">
              {Math.round(max)}
            </SvgText>
            <SvgText
              x={containerWidth - 6}
              y={midY + 4}
              fontSize="10"
              fill="#8E8E93"
              textAnchor="end">
              {Math.round((max + min) / 2)}
            </SvgText>
            <SvgText
              x={containerWidth - 6}
              y={bottomY}
              fontSize="10"
              fill="#8E8E93"
              textAnchor="end">
              {Math.round(min)}
            </SvgText>
          </>
        )}

        {/* X-Axis Labels */}
        {showXAxis &&
          xAxisIndices.map(idx => {
            const p = points[idx];
            return (
              <SvgText
                key={idx}
                x={p.x}
                y={bottomY + 15}
                fontSize="10"
                fill="#8E8E93"
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === data.length - 1
                    ? 'end'
                    : 'middle'
                }>
                {p.name}
              </SvgText>
            );
          })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  chartWrapper: {
    width: '100%',
    marginTop: 10,
    alignItems: 'center',
    overflow: 'hidden',
  },
});

