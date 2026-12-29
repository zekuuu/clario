// Native styling for the NSIS wizard. The original controls retain their
// keyboard navigation, accessibility providers and installer behavior.
#include <windows.h>
#include <commctrl.h>
#include <dwmapi.h>
#include <uxtheme.h>
#include <algorithm>
#include <cwchar>

namespace {
constexpr COLORREF background = RGB(13, 29, 43);
constexpr COLORREF surface = RGB(22, 43, 57);
constexpr COLORREF border = RGB(58, 82, 96);
constexpr COLORREF text = RGB(238, 247, 245);
constexpr COLORREF muted = RGB(166, 191, 195);
constexpr COLORREF accent = RGB(62, 218, 184);
constexpr COLORREF accentHover = RGB(100, 231, 204);
constexpr COLORREF accentText = RGB(9, 40, 43);
constexpr UINT_PTR subclassId = 0xC1A0;
constexpr UINT_PTR themeTimer = 0xC1A1;
constexpr UINT_PTR progressTimer = 0xC1A2;
constexpr int statusLabelId = 1006;

HBRUSH backgroundBrush;
HBRUSH surfaceBrush;
HFONT headerFont;
HINSTANCE skinModule;
HICON darkHeaderIcon;
HICON darkSmallIcon;
HWND wizard;

// NSIS moves its bar once per instruction, so one large file holds it still and the rest then jumps.
// It does report how much of the current file is written, so the bar follows that instead.
struct Progress {
    double target = 0;
    double shown = 0;
    bool measured = false;
    bool removing = false;
    int percent = -1;
} progress;

int Scale(HWND window, int value) {
    return MulDiv(value, GetDpiForWindow(window), 96);
}

void Fill(HDC dc, const RECT& rect, COLORREF color) {
    HBRUSH brush = CreateSolidBrush(color);
    FillRect(dc, &rect, brush);
    DeleteObject(brush);
}

void Rounded(HDC dc, RECT rect, COLORREF fill, COLORREF outline, int radius) {
    HBRUSH brush = CreateSolidBrush(fill);
    HPEN pen = CreatePen(PS_SOLID, 1, outline);
    HGDIOBJ previousBrush = SelectObject(dc, brush);
    HGDIOBJ previousPen = SelectObject(dc, pen);
    RoundRect(dc, rect.left, rect.top, rect.right, rect.bottom, radius, radius);
    SelectObject(dc, previousPen);
    SelectObject(dc, previousBrush);
    DeleteObject(pen);
    DeleteObject(brush);
}

void Caption(HWND control, HDC dc, RECT rect, COLORREF color, UINT flags) {
    wchar_t label[2048]{};
    GetWindowTextW(control, label, ARRAYSIZE(label));
    HFONT font = reinterpret_cast<HFONT>(SendMessageW(control, WM_GETFONT, 0, 0));
    HGDIOBJ oldFont = SelectObject(dc, font ? font : GetStockObject(DEFAULT_GUI_FONT));
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, color);
    if (SendMessageW(control, WM_QUERYUISTATE, 0, 0) & UISF_HIDEACCEL) flags |= DT_HIDEPREFIX;
    DrawTextW(dc, label, -1, &rect, flags);
    SelectObject(dc, oldFont);
}

void PaintButton(HWND control, HDC dc) {
    RECT bounds{};
    GetClientRect(control, &bounds);
    const LONG_PTR style = GetWindowLongPtrW(control, GWL_STYLE);
    const int type = static_cast<int>(style & BS_TYPEMASK);
    const bool enabled = IsWindowEnabled(control) != FALSE;
    const bool focused = GetFocus() == control;
    const bool pressed = (SendMessageW(control, BM_GETSTATE, 0, 0) & BST_PUSHED) != 0;
    POINT cursor{};
    GetCursorPos(&cursor);
    ScreenToClient(control, &cursor);
    const bool hovered = enabled && PtInRect(&bounds, cursor);
    const bool radio = type == BS_RADIOBUTTON || type == BS_AUTORADIOBUTTON;
    const bool check = type == BS_CHECKBOX || type == BS_AUTOCHECKBOX || type == BS_3STATE || type == BS_AUTO3STATE;
    const COLORREF labelColor = enabled ? text : muted;
    const int radius = Scale(control, 8);

    if (type == BS_GROUPBOX) {
        // Group boxes are siblings of their contained controls in NSIS. Paint
        // only the outline so the edit field and Browse button remain visible.
        RECT frame = bounds;
        frame.top += Scale(control, 8);
        HPEN pen = CreatePen(PS_SOLID, 1, border);
        HGDIOBJ oldPen = SelectObject(dc, pen);
        HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(NULL_BRUSH));
        RoundRect(dc, frame.left, frame.top, frame.right, frame.bottom, radius, radius);
        SelectObject(dc, oldBrush);
        SelectObject(dc, oldPen);
        DeleteObject(pen);
        RECT title = bounds;
        title.left += Scale(control, 10);
        title.bottom = title.top + Scale(control, 18);
        wchar_t label[256]{};
        GetWindowTextW(control, label, ARRAYSIZE(label));
        HFONT font = reinterpret_cast<HFONT>(SendMessageW(control, WM_GETFONT, 0, 0));
        HGDIOBJ oldFont = SelectObject(dc, font ? font : GetStockObject(DEFAULT_GUI_FONT));
        SIZE size{};
        GetTextExtentPoint32W(dc, label, static_cast<int>(wcslen(label)), &size);
        SelectObject(dc, oldFont);
        title.right = title.left + size.cx + Scale(control, 5);
        Fill(dc, title, background);
        Caption(control, dc, title, muted, DT_LEFT | DT_SINGLELINE);
        return;
    }

    Fill(dc, bounds, background);

    if (radio || check) {
        const int size = Scale(control, 16);
        const int top = (bounds.bottom - size) / 2;
        RECT mark{Scale(control, 2), top, Scale(control, 2) + size, top + size};
        const bool selected = SendMessageW(control, BM_GETCHECK, 0, 0) != BST_UNCHECKED;
        Rounded(dc, mark, selected ? accent : surface, focused || hovered ? accent : border,
                radio ? size : Scale(control, 5));
        if (selected) {
            if (radio) {
                InflateRect(&mark, -Scale(control, 5), -Scale(control, 5));
                Rounded(dc, mark, accentText, accentText, size);
            } else {
                HPEN pen = CreatePen(PS_SOLID, Scale(control, 2), accentText);
                HGDIOBJ oldPen = SelectObject(dc, pen);
                MoveToEx(dc, mark.left + Scale(control, 4), mark.top + Scale(control, 8), nullptr);
                LineTo(dc, mark.left + Scale(control, 7), mark.top + Scale(control, 11));
                LineTo(dc, mark.left + Scale(control, 12), mark.top + Scale(control, 5));
                SelectObject(dc, oldPen);
                DeleteObject(pen);
            }
        }
        RECT label = bounds;
        label.left += size + Scale(control, 10);
        Caption(control, dc, label, labelColor, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        if (focused) {
            InflateRect(&bounds, -1, -1);
            DrawFocusRect(dc, &bounds);
        }
        return;
    }

    const bool primary = GetParent(control) == wizard && GetDlgCtrlID(control) == IDOK;
    const COLORREF fill = !enabled ? surface : primary ? (hovered ? accentHover : accent) : (hovered ? border : surface);
    const COLORREF outline = focused ? text : primary && enabled ? fill : border;
    RECT button = bounds;
    InflateRect(&button, -1, -1);
    if (pressed) OffsetRect(&button, 0, 1);
    Rounded(dc, button, fill, outline, radius);
    Caption(control, dc, button, primary && enabled ? accentText : labelColor, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    if (focused) {
        InflateRect(&button, -Scale(control, 2), -Scale(control, 2));
        HPEN pen = CreatePen(PS_SOLID, 1, primary ? accentText : accent);
        HGDIOBJ oldPen = SelectObject(dc, pen);
        HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(NULL_BRUSH));
        RoundRect(dc, button.left, button.top, button.right, button.bottom, radius, radius);
        SelectObject(dc, oldBrush);
        SelectObject(dc, oldPen);
        DeleteObject(pen);
    }
}

LRESULT CALLBACK ButtonProc(HWND control, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR) {
    switch (message) {
    case WM_PAINT: {
        PAINTSTRUCT paint{};
        HDC dc = BeginPaint(control, &paint);
        PaintButton(control, dc);
        EndPaint(control, &paint);
        return 0;
    }
    case WM_PRINTCLIENT:
        PaintButton(control, reinterpret_cast<HDC>(wparam));
        return 0;
    case WM_ERASEBKGND:
        return 1;
    case WM_MOUSEMOVE: {
        TRACKMOUSEEVENT track{sizeof(track), TME_LEAVE, control, 0};
        TrackMouseEvent(&track);
        break;
    }
    case WM_NCDESTROY:
        RemoveWindowSubclass(control, ButtonProc, id);
        return DefSubclassProc(control, message, wparam, lparam);
    }
    switch (message) {
    case WM_SETFOCUS: case WM_KILLFOCUS: case WM_ENABLE: case WM_SETTEXT: case WM_UPDATEUISTATE:
    case BM_SETCHECK: case BM_SETSTATE: case BM_SETSTYLE: {
        // For these messages Windows draws its own white button straight to the screen, and it stays
        // there while setup prepares the next page. Keep that drawing off and paint ours at once.
        const bool visible = (GetWindowLongPtrW(control, GWL_STYLE) & WS_VISIBLE) != 0;
        if (visible) DefSubclassProc(control, WM_SETREDRAW, FALSE, 0);
        LRESULT result = DefSubclassProc(control, message, wparam, lparam);
        if (visible) {
            DefSubclassProc(control, WM_SETREDRAW, TRUE, 0);
            RedrawWindow(control, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW);
        }
        return result;
    }
    }
    LRESULT result = DefSubclassProc(control, message, wparam, lparam);
    switch (message) {
    case WM_MOUSEMOVE: case WM_MOUSELEAVE: case WM_LBUTTONDOWN: case WM_LBUTTONUP: case WM_KEYDOWN: case WM_KEYUP:
        InvalidateRect(control, nullptr, FALSE);
        break;
    }
    return result;
}

// Shares of the installed bytes: the app about 18%, notices about 4%, the bundled service the rest.
void ReadStatus(const wchar_t* status) {
    if (wcsncmp(status, L"Delete", 6) == 0 || wcsncmp(status, L"Remove", 6) == 0) progress.removing = true;
    const wchar_t* dots = wcsstr(status, L"... ");
    const double part = dots ? std::min(std::max(_wtoi(dots + 4), 0), 100) / 100.0 : 0;
    if (wcsstr(status, L"clario-backend.exe")) {
        progress.measured = true;
        progress.target = std::max(progress.target, 0.22 + 0.76 * part);
    } else if (wcsstr(status, L"clario.exe") && dots) {
        progress.measured = true;
        progress.target = std::max(progress.target, 0.18 * part);
    }
}

LRESULT CALLBACK StatusProc(HWND control, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR) {
    if (message == WM_NCDESTROY) RemoveWindowSubclass(control, StatusProc, id);
    if (message == WM_SETTEXT && lparam) {
        const auto* status = reinterpret_cast<const wchar_t*>(lparam);
        ReadStatus(status);
        // File names mean little to most people. The full log stays under "Show details".
        if (!wcsstr(status, L"Windows component")) {
            wchar_t plain[64]{};
            if (progress.percent >= 100) wcscpy_s(plain, L"Done");
            else swprintf_s(plain, L"%s %d%%", progress.removing ? L"Removing\x2026" : L"Installing\x2026", std::max(progress.percent, 0));
            return DefSubclassProc(control, message, wparam, reinterpret_cast<LPARAM>(plain));
        }
    }
    return DefSubclassProc(control, message, wparam, lparam);
}

void AdvanceProgress(HWND control) {
    PBRANGE range{};
    SendMessageW(control, PBM_GETRANGE, TRUE, reinterpret_cast<LPARAM>(&range));
    const int position = static_cast<int>(SendMessageW(control, PBM_GETPOS, 0, 0));
    const double steps = range.iHigh > range.iLow ? double(position - range.iLow) / (range.iHigh - range.iLow) : 0;
    if (steps >= 1) progress.target = 1;
    else if (!progress.measured && progress.removing) progress.target = std::max(progress.target, steps);
    const double gap = progress.target - progress.shown;
    if (gap <= 0) return;
    progress.shown = gap < 0.01 ? progress.target : progress.shown + gap * 0.15;
    const int percent = static_cast<int>(progress.shown * 100);
    if (percent != progress.percent) {
        progress.percent = percent;
        SetWindowTextW(GetDlgItem(GetParent(control), statusLabelId), L"");
    }
    InvalidateRect(control, nullptr, FALSE);
}

void PaintProgress(HWND control, HDC dc) {
    // Drawn four times larger and scaled down, which smooths the round ends and avoids flicker.
    constexpr int zoom = 4;
    RECT client{};
    GetClientRect(control, &client);
    const int width = client.right * zoom, height = client.bottom * zoom;
    HDC memory = CreateCompatibleDC(dc);
    HBITMAP bitmap = CreateCompatibleBitmap(dc, width, height);
    HGDIOBJ previous = SelectObject(memory, bitmap);
    RECT track{0, 0, width, height};
    Fill(memory, track, background);
    const int bar = std::min(height, Scale(control, 10) * zoom);
    track.top = (height - bar) / 2;
    track.bottom = track.top + bar;
    Rounded(memory, track, border, border, bar);
    if (progress.shown > 0) {
        track.right = std::max(bar, static_cast<int>(width * progress.shown));
        Rounded(memory, track, accent, accent, bar);
    }
    SetStretchBltMode(dc, HALFTONE);
    SetBrushOrgEx(dc, 0, 0, nullptr);
    StretchBlt(dc, 0, 0, client.right, client.bottom, memory, 0, 0, width, height, SRCCOPY);
    SelectObject(memory, previous);
    DeleteObject(bitmap);
    DeleteDC(memory);
}

LRESULT CALLBACK ProgressProc(HWND control, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR) {
    if (message == WM_PAINT) {
        PAINTSTRUCT paint{};
        HDC dc = BeginPaint(control, &paint);
        PaintProgress(control, dc);
        EndPaint(control, &paint);
        return 0;
    }
    if (message == WM_ERASEBKGND) return 1;
    if (message == WM_TIMER && wparam == progressTimer) {
        AdvanceProgress(control);
        return 0;
    }
    if (message == WM_NCDESTROY) {
        KillTimer(control, progressTimer);
        RemoveWindowSubclass(control, ProgressProc, id);
    }
    return DefSubclassProc(control, message, wparam, lparam);
}

LRESULT CALLBACK DialogProc(HWND window, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR);
void NormalizeNavigation();

LRESULT CALLBACK EditProc(HWND control, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR) {
    if (message == WM_NCDESTROY) RemoveWindowSubclass(control, EditProc, id);
    LRESULT result = DefSubclassProc(control, message, wparam, lparam);
    if (message == WM_NCCALCSIZE && !(GetWindowLongPtrW(control, GWL_STYLE) & ES_MULTILINE)) {
        // A single-line Win32 edit lays out its text at the top of the client
        // area. Center that area inside the larger, padded input control.
        RECT* client = wparam ? &reinterpret_cast<NCCALCSIZE_PARAMS*>(lparam)->rgrc[0]
                              : reinterpret_cast<RECT*>(lparam);
        HDC dc = GetDC(control);
        HFONT font = reinterpret_cast<HFONT>(SendMessageW(control, WM_GETFONT, 0, 0));
        HGDIOBJ oldFont = SelectObject(dc, font ? font : GetStockObject(DEFAULT_GUI_FONT));
        TEXTMETRICW metrics{};
        GetTextMetricsW(dc, &metrics);
        SelectObject(dc, oldFont);
        ReleaseDC(control, dc);
        const LONG extra = std::max(0L, client->bottom - client->top - metrics.tmHeight - Scale(control, 2));
        client->top += extra / 2;
        client->bottom -= extra - extra / 2;
    } else if (message == WM_NCPAINT) {
        RECT rect{};
        GetWindowRect(control, &rect);
        RECT client{};
        GetClientRect(control, &client);
        MapWindowPoints(control, nullptr, reinterpret_cast<POINT*>(&client), 2);
        OffsetRect(&client, -rect.left, -rect.top);
        OffsetRect(&rect, -rect.left, -rect.top);
        HDC dc = GetWindowDC(control);
        const int saved = SaveDC(dc);
        ExcludeClipRect(dc, client.left, client.top, client.right, client.bottom);
        Fill(dc, rect, surface);
        RestoreDC(dc, saved);
        HBRUSH brush = CreateSolidBrush(GetFocus() == control ? accent : border);
        FrameRect(dc, &rect, brush);
        InflateRect(&rect, -1, -1);
        FrameRect(dc, &rect, brush);
        DeleteObject(brush);
        ReleaseDC(control, dc);
    } else if (message == WM_SETFOCUS || message == WM_KILLFOCUS) {
        RedrawWindow(control, nullptr, nullptr, RDW_INVALIDATE | RDW_FRAME);
    }
    return result;
}

BOOL CALLBACK ThemeControl(HWND control, LPARAM) {
    wchar_t name[64]{};
    GetClassNameW(control, name, ARRAYSIZE(name));
    DWORD_PTR previous{};
    if (wcscmp(name, L"Button") == 0) {
        if (!GetWindowSubclass(control, ButtonProc, subclassId, &previous)) {
            SetWindowSubclass(control, ButtonProc, subclassId, 0);
            InvalidateRect(control, nullptr, TRUE);
        }
    } else if (wcscmp(name, L"#32770") == 0) {
        if (!GetWindowSubclass(control, DialogProc, subclassId, &previous)) {
            SetWindowSubclass(control, DialogProc, subclassId, 0);
            InvalidateRect(control, nullptr, TRUE);
        }
    } else if (wcscmp(name, PROGRESS_CLASSW) == 0) {
        if (!GetWindowSubclass(control, ProgressProc, subclassId, &previous)) {
            progress = {};
            SetWindowSubclass(control, ProgressProc, subclassId, 0);
            SetTimer(control, progressTimer, 16, nullptr);
            if (HWND status = GetDlgItem(GetParent(control), statusLabelId)) SetWindowSubclass(status, StatusProc, subclassId, 0);
            InvalidateRect(control, nullptr, TRUE);
        }
    } else if (wcscmp(name, WC_LISTVIEWW) == 0 && !GetPropW(control, L"ClarioThemed")) {
        SetPropW(control, L"ClarioThemed", reinterpret_cast<HANDLE>(1));
        ListView_SetBkColor(control, surface);
        ListView_SetTextBkColor(control, surface);
        ListView_SetTextColor(control, text);
    } else if (wcscmp(name, WC_TREEVIEWW) == 0 && !GetPropW(control, L"ClarioThemed")) {
        SetPropW(control, L"ClarioThemed", reinterpret_cast<HANDLE>(1));
        TreeView_SetBkColor(control, surface);
        TreeView_SetTextColor(control, text);
    } else if (wcscmp(name, L"Edit") == 0 && !GetPropW(control, L"ClarioThemed")) {
        SetPropW(control, L"ClarioThemed", reinterpret_cast<HANDLE>(1));
        SetWindowTheme(control, L"", L"");
        SetWindowSubclass(control, EditProc, subclassId, 0);
        const int padding = Scale(control, 8);
        SendMessageW(control, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, MAKELPARAM(padding, padding));
        SetWindowPos(control, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
        RedrawWindow(control, nullptr, nullptr, RDW_INVALIDATE | RDW_FRAME);
    }
    return TRUE;
}

LRESULT CALLBACK DialogProc(HWND window, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR id, DWORD_PTR) {
    switch (message) {
    case WM_ERASEBKGND: {
        RECT rect{};
        GetClientRect(window, &rect);
        Fill(reinterpret_cast<HDC>(wparam), rect, background);
        return 1;
    }
    case WM_CTLCOLORDLG:
    case WM_CTLCOLORSTATIC:
    case WM_CTLCOLOREDIT:
    case WM_CTLCOLORLISTBOX:
    case WM_CTLCOLORBTN: {
        HDC dc = reinterpret_cast<HDC>(wparam);
        HWND child = reinterpret_cast<HWND>(lparam);
        int childId = GetDlgCtrlID(child);
        const bool header = window == wizard && (childId == 1034 || childId == 1037 || childId == 1038 || childId == 1039 || childId == 1046);
        const bool field = message == WM_CTLCOLOREDIT || message == WM_CTLCOLORLISTBOX;
        const bool tinted = header || field;
        SetTextColor(dc, IsWindowEnabled(child) ? (childId == 1038 || childId == 1256 ? muted : text) : muted);
        SetBkMode(dc, OPAQUE);
        SetBkColor(dc, tinted ? surface : background);
        return reinterpret_cast<LRESULT>(tinted ? surfaceBrush : backgroundBrush);
    }
    case WM_TIMER:
        if (window == wizard && wparam == themeTimer) {
            EnumChildWindows(wizard, ThemeControl, 0);
            NormalizeNavigation();
            return 0;
        }
        break;
    case WM_NCDESTROY:
        if (window == wizard) {
            KillTimer(wizard, themeTimer);
            wizard = nullptr;
            DeleteObject(backgroundBrush);
            DeleteObject(surfaceBrush);
            DeleteObject(headerFont);
            if (darkHeaderIcon) DestroyIcon(darkHeaderIcon);
            if (darkSmallIcon) DestroyIcon(darkSmallIcon);
            backgroundBrush = nullptr;
            surfaceBrush = nullptr;
            headerFont = nullptr;
            darkHeaderIcon = nullptr;
            darkSmallIcon = nullptr;
        }
        RemoveWindowSubclass(window, DialogProc, id);
        break;
    }
    return DefSubclassProc(window, message, wparam, lparam);
}

void NormalizeNavigation() {
    HWND next = GetDlgItem(wizard, IDOK);
    HWND back = GetDlgItem(wizard, 3);
    wchar_t label[80]{};
    GetWindowTextW(next, label, ARRAYSIZE(label));
    if (wcscmp(label, L"&Next >") == 0 || wcscmp(label, L"Next >") == 0) SetWindowTextW(next, L"&Continue");
    GetWindowTextW(back, label, ARRAYSIZE(label));
    if (wcscmp(label, L"< &Back") == 0 || wcscmp(label, L"< Back") == 0) SetWindowTextW(back, L"&Back");
}

void StyleNavigation() {
    NormalizeNavigation();
    // Put the version label in the navigation row instead of the old NSIS
    // branding strip above the buttons. All actions keep their original IDs.
    RECT primary{}, backRect{};
    GetWindowRect(GetDlgItem(wizard, IDOK), &primary);
    GetWindowRect(GetDlgItem(wizard, 3), &backRect);
    MapWindowPoints(nullptr, wizard, reinterpret_cast<POINT*>(&primary), 2);
    MapWindowPoints(nullptr, wizard, reinterpret_cast<POINT*>(&backRect), 2);
    HWND branding = GetDlgItem(wizard, 1256);
    const int left = Scale(wizard, 20);
    const int height = Scale(wizard, 19);
    SetWindowPos(branding, nullptr, left, primary.top + (primary.bottom - primary.top - height) / 2,
        std::max(0L, backRect.left - left - Scale(wizard, 14)), height, SWP_NOZORDER | SWP_NOACTIVATE);
    ShowWindow(GetDlgItem(wizard, 1028), SW_HIDE);
    ShowWindow(GetDlgItem(wizard, 1035), SW_HIDE);
    ShowWindow(GetDlgItem(wizard, 1036), SW_HIDE);
    ShowWindow(GetDlgItem(wizard, 1045), SW_HIDE);
}
} // namespace

BOOL WINAPI DllMain(HINSTANCE instance, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) skinModule = instance;
    return TRUE;
}

extern "C" void __cdecl Apply(HWND parent, int, wchar_t*, void*, void*) {
    // Leave system high-contrast themes entirely in Windows' control.
    HIGHCONTRASTW highContrast{sizeof(highContrast)};
    if (SystemParametersInfoW(SPI_GETHIGHCONTRAST, sizeof(highContrast), &highContrast, 0) &&
        (highContrast.dwFlags & HCF_HIGHCONTRASTON)) return;
    if (!parent) return;
    if (wizard != parent) {
        wizard = parent;
        backgroundBrush = CreateSolidBrush(background);
        surfaceBrush = CreateSolidBrush(surface);
        SetWindowSubclass(wizard, DialogProc, subclassId, 0);
        BOOL dark = TRUE;
        DwmSetWindowAttribute(wizard, 20, &dark, sizeof(dark));
        COLORREF caption = background;
        COLORREF captionText = text;
        DwmSetWindowAttribute(wizard, 35, &caption, sizeof(caption));
        DwmSetWindowAttribute(wizard, 36, &captionText, sizeof(captionText));
        // Keep the normal application/file icon on Windows' light surfaces,
        // and use the white-checkmark brand icon in the dark wizard itself.
        HWND headerImage = GetDlgItem(wizard, 1039);
        RECT iconBounds{};
        GetClientRect(headerImage, &iconBounds);
        const int iconSize = std::max(Scale(wizard, 24), static_cast<int>(std::min(iconBounds.right, iconBounds.bottom)));
        darkHeaderIcon = static_cast<HICON>(LoadImageW(skinModule, MAKEINTRESOURCEW(101), IMAGE_ICON, iconSize, iconSize, LR_DEFAULTCOLOR));
        const int smallSize = GetSystemMetricsForDpi(SM_CXSMICON, GetDpiForWindow(wizard));
        darkSmallIcon = static_cast<HICON>(LoadImageW(skinModule, MAKEINTRESOURCEW(101), IMAGE_ICON, smallSize, smallSize, LR_DEFAULTCOLOR));
        if (darkHeaderIcon) {
            SendMessageW(headerImage, STM_SETICON, reinterpret_cast<WPARAM>(darkHeaderIcon), 0);
            SendMessageW(wizard, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(darkHeaderIcon));
        }
        if (darkSmallIcon) SendMessageW(wizard, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(darkSmallIcon));
        headerFont = CreateFontW(-Scale(wizard, 19), 0, 0, 0, FW_SEMIBOLD, FALSE, FALSE, FALSE,
            DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY, DEFAULT_PITCH, L"Segoe UI");
        HWND title = GetDlgItem(wizard, 1037);
        SendMessageW(title, WM_SETFONT, reinterpret_cast<WPARAM>(headerFont), TRUE);
        // The larger font needs more height than NSIS gives the title, or letters such as "g" are cut off.
        RECT titleBounds{};
        GetWindowRect(title, &titleBounds);
        MapWindowPoints(nullptr, wizard, reinterpret_cast<POINT*>(&titleBounds), 2);
        const int extra = Scale(wizard, 5);
        SetWindowPos(title, nullptr, titleBounds.left, titleBounds.top - extra, titleBounds.right - titleBounds.left,
            titleBounds.bottom - titleBounds.top + extra, SWP_NOZORDER | SWP_NOACTIVATE);
        SetTimer(wizard, themeTimer, 100, nullptr);
    }
    StyleNavigation();
    EnumChildWindows(wizard, ThemeControl, 0);
    RedrawWindow(wizard, nullptr, nullptr, RDW_ERASE | RDW_INVALIDATE | RDW_ALLCHILDREN);
}
