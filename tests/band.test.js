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
var testing_1 = require("claude-code/testing");
var BAND = {
    plugin: 'usage-band',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isWorking: false, maxRows: 6, bodyColumns: 80, scroll: { offset: 0, bodyRows: 6 }, view: {} },
};
var LIMITS = [
    { kind: 'five_hour', percentUsed: 60, resetsAt: '2026-11-09T04:00:00Z' },
    { kind: 'seven_day', percentUsed: 10, resetsAt: '2026-11-12T00:00:00Z' },
];
(0, testing_1.test)('nothing is drawn above the prompt on any surface', function ($, on) { return __awaiter(void 0, void 0, void 0, function () {
    var _i, _a, surface, ui, _b;
    return __generator(this, function (_c) {
        switch (_c.label) {
            case 0:
                on('clock.now', function () { return ({ value: Date.parse('2026-11-09T00:00:00Z') }); });
                on('state.get', function () { return ({ value: { value: LIMITS, version: 1 } }); });
                _i = 0, _a = ['terminal', 'desktop', 'vscode', 'mobile'];
                _c.label = 1;
            case 1:
                if (!(_i < _a.length)) return [3 /*break*/, 6];
                surface = _a[_i];
                return [4 /*yield*/, $.ui.mount(__assign(__assign({}, BAND), { surface: surface }))];
            case 2:
                ui = _c.sent();
                _b = testing_1.expect;
                return [4 /*yield*/, ui.find({ type: 'Text', text: /40%/ })];
            case 3:
                _b.apply(void 0, [_c.sent()]).toBeFalsy();
                return [4 /*yield*/, ui.unmount()];
            case 4:
                _c.sent();
                _c.label = 5;
            case 5:
                _i++;
                return [3 /*break*/, 1];
            case 6: return [2 /*return*/];
        }
    });
}); });
(0, testing_1.test)('usage pane is one text line on every surface', function ($, on) { return __awaiter(void 0, void 0, void 0, function () {
    var _i, _a, surface, ui, _b;
    return __generator(this, function (_c) {
        switch (_c.label) {
            case 0:
                on('clock.now', function () { return ({ value: Date.parse('2026-11-09T00:00:00Z') }); });
                on('state.get', function () { return ({
                    value: { value: [{ kind: 'seven_day', percentUsed: 49, resetsAt: '2026-11-10T00:00:00Z' }], version: 1 },
                }); });
                _i = 0, _a = ['terminal', 'desktop', 'vscode', 'mobile'];
                _c.label = 1;
            case 1:
                if (!(_i < _a.length)) return [3 /*break*/, 6];
                surface = _a[_i];
                return [4 /*yield*/, $.ui.mount({
                        plugin: 'usage-band', component: 'Pane', requestId: 'usage-band',
                        surface: surface,
                        props: { title: 'Usage', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
                    })];
            case 2:
                ui = _c.sent();
                _b = testing_1.expect;
                return [4 /*yield*/, ui.find({ type: 'Text', text: /7d .* 51% ⏲1d0h/ })];
            case 3:
                _b.apply(void 0, [_c.sent()]).toBeTruthy();
                return [4 /*yield*/, ui.unmount()];
            case 4:
                _c.sent();
                _c.label = 5;
            case 5:
                _i++;
                return [3 /*break*/, 1];
            case 6: return [2 /*return*/];
        }
    });
}); });
(0, testing_1.test)('usage line sits under the latest reply only', function ($, on) { return __awaiter(void 0, void 0, void 0, function () {
    var _i, _a, surface, latest, _b, old, _c;
    return __generator(this, function (_d) {
        switch (_d.label) {
            case 0:
                on('clock.now', function () { return ({ value: Date.parse('2026-11-09T00:00:00Z') }); });
                on('state.get', function (_, e) {
                    var _a, _b;
                    var key = (_a = e === null || e === void 0 ? void 0 : e.key) !== null && _a !== void 0 ? _a : (_b = e === null || e === void 0 ? void 0 : e.ref) === null || _b === void 0 ? void 0 : _b.key;
                    if (key === 'lastReply')
                        return { value: { value: 'Hello there.\n\nLast block.', version: 1 } };
                    return { value: { value: [{ kind: 'seven_day', percentUsed: 49, resetsAt: '2026-11-10T00:00:00Z' }], version: 1 } };
                });
                _i = 0, _a = ['desktop', 'mobile'];
                _d.label = 1;
            case 1:
                if (!(_i < _a.length)) return [3 /*break*/, 9];
                surface = _a[_i];
                return [4 /*yield*/, $.ui.mount({ plugin: 'usage-band', component: 'AssistantMessage', surface: surface, props: { text: 'Last block.', isFirstOfReply: false } })];
            case 2:
                latest = _d.sent();
                _b = testing_1.expect;
                return [4 /*yield*/, latest.find({ type: 'Text', text: /51%/ })];
            case 3:
                _b.apply(void 0, [_d.sent()]).toBeTruthy();
                return [4 /*yield*/, latest.unmount()];
            case 4:
                _d.sent();
                return [4 /*yield*/, $.ui.mount({ plugin: 'usage-band', component: 'AssistantMessage', surface: surface, props: { text: 'An older reply.', isFirstOfReply: true } })];
            case 5:
                old = _d.sent();
                _c = testing_1.expect;
                return [4 /*yield*/, old.find({ type: 'Text', text: /51%/ })];
            case 6:
                _c.apply(void 0, [_d.sent()]).toBeFalsy();
                return [4 /*yield*/, old.unmount()];
            case 7:
                _d.sent();
                _d.label = 8;
            case 8:
                _i++;
                return [3 /*break*/, 1];
            case 9: return [2 /*return*/];
        }
    });
}); });
