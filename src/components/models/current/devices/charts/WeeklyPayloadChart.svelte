<script lang="ts">
  import type { ApexOptions } from "apexcharts";
  import { Chart } from "@flowbite-svelte-plugins/chart";
  import type { DeviceStatistics, WeekStreamCount } from "$lib";
  import { onMount } from "svelte";
  import { CHART_FONT, chartColours } from "./look";

  // WeekStreamCount
  let { statistics } = $props<{ statistics: DeviceStatistics }>();
  let options: ApexOptions = {
    chart: {
      height: "300px",
      type: "line",
      fontFamily: CHART_FONT,
      dropShadow: {
        enabled: false,
      },
      toolbar: {
        show: false,
      },
    },
    tooltip: {
      enabled: true,
      x: {
        show: false,
      },
    },
    dataLabels: {
      enabled: false,
    },
    stroke: {
      width: 6,
      curve: "smooth",
    },
    grid: {
      show: true,
      strokeDashArray: 4,
      padding: {
        left: 20,
        right: 2,
        top: -26,
      },
    },
    series: [],
    legend: {
      show: false,
    },
    xaxis: {
      categories: [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ],
      labels: {
        show: true,
        style: {
          fontFamily: CHART_FONT,
          cssClass: "text-xs font-normal fill-muted",
        },
      },
      axisBorder: {
        show: false,
      },
      axisTicks: {
        show: false,
      },
    },
    yaxis: {
      show: false,
    },
  };

  onMount(() => {
    const groupedData: Record<string, WeekStreamCount[]> = {};

    for (const item of statistics.deviceWeeklyCounts) {
      if (!groupedData[item.week_label]) {
        groupedData[item.week_label] = [];
      }
      groupedData[item.week_label].push(item);
    }

    const colors = chartColours();
    for (const name in groupedData) {
      const data: number[] = groupedData[name].map((item) => item.stream_count);
      if (!(options.series as ApexAxisChartSeries[] | undefined)) {
        options.series = [];
      }
      (options.series as ApexAxisChartSeries[] | undefined)?.push({
        name,
        data,
        color: colors.shift() ?? "currentColor",
      });
    }
  });
</script>

<Chart {options} />
