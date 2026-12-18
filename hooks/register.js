"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.register = void 0;
var claude_code_1 = require("claude-code");
// Bar design borrowed from sirmalloc/ccstatusline (Block/Weekly Usage):
// remaining-bar colored by level, plus a time cursor showing how much of the window has passed.
var limits = (0, claude_code_1.atom)({ plugin: 'usage-band', key: 'limits' }, []);
// Text of the latest main reply, so the usage line is drawn under that reply alone
var lastReply = (0, claude_code_1.atom)({ plugin: 'usage-band', key: 'lastReply' }, '');
var WINDOWS = {
    five_hour: { name: '5h', ms: 5 * 3600000 },
    seven_day: { name: '7d', ms: 7 * 86400000 },
    spend_limit: { name: '$' },
};
// Unknown kinds (e.g. a per-model weekly window): shorten "seven_day_fable" -> "7d-fable"
function shortName(kind) {
    return kind.replace('five_hour', '5h').replace('seven_day', '7d').replace(/_/g, '-');
}
function untilText(ms) {
    if (!(ms > 0))
        return 'now';
    var m = Math.round(ms / 60000);
    var d = Math.floor(m / 1440);
    var h = Math.floor((m % 1440) / 60);
    if (d > 0)
        return "".concat(d, "d").concat(h, "h");
    if (h > 0)
        return "".concat(h, "h").concat(m % 60, "m");
    return "".concat(m, "m");
}
function rows(list, now) {
    return list.map(function (l) {
        var _a;
        var w = (_a = WINDOWS[l.kind]) !== null && _a !== void 0 ? _a : { name: shortName(l.kind), ms: l.kind.startsWith('seven_day') ? 7 * 86400000 : undefined };
        var left = Math.max(0, Math.min(100, Math.round(100 - l.percentUsed)));
        var toReset = l.resetsAt ? Date.parse(l.resetsAt) - now : NaN;
        var elapsed = w.ms && toReset > 0 ? Math.max(0, Math.min(100, Math.round(100 - (toReset / w.ms) * 100))) : undefined;
        return {
            name: w.name,
            left: left,
            elapsed: elapsed,
            until: Number.isNaN(toReset) ? '' : untilText(toReset),
            color: left > 50 ? 'success' : left > 20 ? 'warning' : 'error',
            fast: elapsed !== undefined && l.percentUsed > elapsed + 10,
        };
    });
}
function statusText(rs) {
    return rs.map(function (r) { return "".concat(r.name, " ").concat(r.left, "%").concat(r.until ? " \u23F2".concat(r.until) : ''); }).join(' · ');
}
// Terminal: character bar, │ is the time cursor
function textBar(r, width) {
    if (width === void 0) { width = 10; }
    var filled = Math.round((r.left / 100) * width);
    var cells = Array.from({ length: width }, function (_, i) { return (i < filled ? '█' : '·'); });
    if (r.elapsed !== undefined) {
        cells[Math.min(width - 1, Math.round(((100 - r.elapsed) / 100) * width))] = '│';
    }
    return cells.join('');
}
// One-line text version with character bars, for footers and command output
function textLine(rs) {
    return rs
        .map(function (r) { return "".concat(r.name, " ").concat(textBar(r), " ").concat(r.left, "%").concat(r.until ? " \u23F2".concat(r.until) : '').concat(r.fast ? ' ⚡' : ''); })
        .join('   ');
}
// Desktop app only: true when the session draws on any surface other than the terminal
function inApp($) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, $.session.surfaces()];
                case 1: return [2 /*return*/, (_a.sent()).some(function (s) { return s !== 'terminal'; })];
            }
        });
    });
}
function refresh($, list) {
    return __awaiter(this, void 0, void 0, function () {
        var got, _a, text, _b, _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    if (!(list !== null && list !== void 0)) return [3 /*break*/, 1];
                    _a = list;
                    return [3 /*break*/, 3];
                case 1: return [4 /*yield*/, $.session.usage()];
                case 2:
                    _a = (_g.sent()).rateLimits;
                    _g.label = 3;
                case 3:
                    got = _a;
                    return [4 /*yield*/, (0, claude_code_1.update)($, limits, function () { return got.map(function (l) { return (__assign({}, l)); }); })];
                case 4:
                    _g.sent();
                    _b = statusText;
                    _c = rows;
                    _d = [got];
                    return [4 /*yield*/, $.clock.now()];
                case 5:
                    text = _b.apply(void 0, [_c.apply(void 0, _d.concat([_g.sent()]))]);
                    _f = (_e = $.ui).status;
                    return [4 /*yield*/, inApp($)];
                case 6:
                    _f.apply(_e, [(_g.sent()) ? text || undefined : undefined]);
                    return [2 /*return*/];
            }
        });
    });
}
var PANE = 'usage-band';
var register = function (on) {
    on('session.start', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var r;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, next(e)];
                case 1:
                    r = _a.sent();
                    return [4 /*yield*/, $.command.register({ name: 'usage-raw', description: 'Show raw rate-limit windows' })];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, $.command.register({ name: 'usage-pane', description: 'Open the usage pane' })];
                case 3:
                    _a.sent();
                    return [4 /*yield*/, refresh($)];
                case 4:
                    _a.sent();
                    return [2 /*return*/, r];
            }
        });
    }); });
    on('command.run', { command: 'usage-pane' }, function ($) { return __awaiter(void 0, void 0, void 0, function () {
        var isPlaced, line, _a, _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4 /*yield*/, $.ui.open({ id: PANE, title: 'Usage' })];
                case 1:
                    isPlaced = (_d.sent()).isPlaced;
                    return [4 /*yield*/, refresh($)];
                case 2:
                    _d.sent();
                    if (isPlaced)
                        return [2 /*return*/, { text: 'Usage pane opened.' }];
                    _a = textLine;
                    _b = rows;
                    return [4 /*yield*/, (0, claude_code_1.read)($, limits)];
                case 3:
                    _c = [_d.sent()];
                    return [4 /*yield*/, $.clock.now()];
                case 4:
                    line = _a.apply(void 0, [_b.apply(void 0, _c.concat([_d.sent()]))]);
                    return [2 /*return*/, { text: line || 'No usage data yet — send a message.' }];
            }
        });
    }); });
    // Side pane (only via /usage-pane): same one-line character bars as the band
    on('ui.render', { component: 'Pane', requestId: PANE }, function ($, e) { return __awaiter(void 0, void 0, void 0, function () {
        var Text, rs, _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    Text = $.ui.resolve(e).Text;
                    _a = rows;
                    return [4 /*yield*/, (0, claude_code_1.read)($, limits)];
                case 1:
                    _b = [_c.sent()];
                    return [4 /*yield*/, $.clock.now()];
                case 2:
                    rs = _a.apply(void 0, _b.concat([_c.sent()]));
                    if (rs.length === 0)
                        return [2 /*return*/, <Text dimColor>No usage data yet — send a message.</Text>];
                    return [2 /*return*/, <Text>{textLine(rs)}</Text>];
            }
        });
    }); });
    on('command.run', { command: 'usage-raw' }, function ($) { return __awaiter(void 0, void 0, void 0, function () {
        var got;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, $.session.usage()];
                case 1:
                    got = (_a.sent()).rateLimits;
                    return [4 /*yield*/, refresh($, got)];
                case 2:
                    _a.sent();
                    return [2 /*return*/, { text: got.length ? JSON.stringify(got, null, 2) : 'No rate-limit data yet' }];
            }
        });
    }); });
    on('session.measure', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, refresh($, e.rateLimits)];
                case 1:
                    _a.sent();
                    return [2 /*return*/, next(e)];
            }
        });
    }); });
    on('turn.complete', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var r;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, next(e)];
                case 1:
                    r = _a.sent();
                    return [4 /*yield*/, refresh($)];
                case 2:
                    _a.sent();
                    if (!(e.agentId === undefined && r.text.trim())) return [3 /*break*/, 4];
                    return [4 /*yield*/, (0, claude_code_1.update)($, lastReply, function () { return r.text.trim(); })];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [2 /*return*/, r];
            }
        });
    }); });
    // Usage line drawn inline under the latest reply (desktop app). A turn.complete
    // note would be folded into "Claude Code notification" there, so draw it here.
    on('ui.render', { component: 'AssistantMessage' }, function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var block, last, rs, _a, _b, _c, Box, Text;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    if (e.surface === 'terminal' || e.props.isSummary)
                        return [2 /*return*/, next(e)];
                    block = e.props.text.trim();
                    return [4 /*yield*/, (0, claude_code_1.read)($, lastReply)];
                case 1:
                    last = _d.sent();
                    if (!block || !last || !last.endsWith(block))
                        return [2 /*return*/, next(e)];
                    _a = rows;
                    return [4 /*yield*/, (0, claude_code_1.read)($, limits)];
                case 2:
                    _b = [_d.sent()];
                    return [4 /*yield*/, $.clock.now()];
                case 3:
                    rs = _a.apply(void 0, _b.concat([_d.sent()]));
                    if (rs.length === 0)
                        return [2 /*return*/, next(e)];
                    _c = $.ui.resolve(e), Box = _c.Box, Text = _c.Text;
                    return [4 /*yield*/, next(e)];
                case 4: return [2 /*return*/, (<Box flexDirection="column" gap="xs">
        {_d.sent()}
        <Text dimColor>{textLine(rs)}</Text>
      </Box>)];
            }
        });
    }); });
};
exports.register = register;
