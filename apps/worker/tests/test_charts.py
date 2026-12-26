"""Native PowerPoint charts become exact data tables, or stay untouched when that would mislead."""

import datetime
import io

from pptx import Presentation
from pptx.chart.data import CategoryChartData, XyChartData
from pptx.enum.chart import XL_CHART_TYPE
from pptx.util import Inches

from parsers.pptx_parser import inspect_pptx


def _chart_issue(kind, data, title=None, axis=None):
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[5])
    slide.shapes.title.text = "Chart slide"
    chart = slide.shapes.add_chart(kind, Inches(1), Inches(2), Inches(6), Inches(4), data).chart
    if title:
        chart.chart_title.text_frame.text = title
    if axis:
        chart.category_axis.axis_title.text_frame.text = axis
    buf = io.BytesIO()
    prs.save(buf)
    return next(i for i in inspect_pptx(buf.getvalue(), "d").issues if i.issue_type == "chart_image")


def _data(categories, *series, **kw):
    data = CategoryChartData(**kw)
    data.categories = categories
    for name, values in series:
        data.add_series(name, values)
    return data


def test_values_title_and_axis():
    data = _data(["RSA-1024", "RSA-2048"], ("Strength", (80, 112)), ("Ratio", (0.1, None)))
    issue = _chart_issue(XL_CHART_TYPE.COLUMN_CLUSTERED, data, "Key strength", "Key")
    table = issue.region_meta["chart_table"]
    assert table["caption"] == "Key strength"  # the axis title is not glued on
    assert table["headers"] == ["Key", "Strength", "Ratio"]
    assert table["rows"] == [["RSA-1024", "80", "0.1"], ["RSA-2048", "112", ""]]
    assert issue.draft_alt_text == "Bar chart: Key strength. The values are in the data table."


def test_percentages_read_as_percentages():
    issue = _chart_issue(XL_CHART_TYPE.PIE, _data(["Yes", "No"], ("Share", (0.875, 0.125)), number_format="0.0%"))
    assert issue.region_meta["chart_table"]["rows"] == [["Yes", "87.5%"], ["No", "12.5%"]]


def test_dates_and_scatter_are_left_for_a_person():
    dates = _data([datetime.date(2026, 1, 1), datetime.date(2026, 2, 1)], ("Users", (3, 4)))
    assert "chart_table" not in _chart_issue(XL_CHART_TYPE.LINE, dates).region_meta
    xy = XyChartData()
    xy.add_series("Points").add_data_point(1, 2)
    assert "chart_table" not in _chart_issue(XL_CHART_TYPE.XY_SCATTER, xy).region_meta
