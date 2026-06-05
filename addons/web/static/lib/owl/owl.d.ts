export type CustomDirectives = Record<string, (node: Element, value: string, modifier: string[]) => void>;
export type Template = (context: any, vnode: any, key?: string) => any;
export type TemplateFunction = (app: any, bdom: any, helpers: any) => Template;
declare class VToggler {
    key: string;
    child: VNode;
    parentEl?: HTMLElement | undefined;
    constructor(key: string, child: VNode);
    mount(parent: HTMLElement, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement): void;
    moveBeforeVNode(other: VToggler | null, afterNode: Node | null): void;
    patch(other: VToggler, withBeforeRemove: boolean): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node | undefined;
    toString(): string;
}
declare function toggler(key: string, child: VNode): VNode<VToggler>;
export type BlockType = (data?: any[], children?: VNode[]) => VNode;
declare function createBlock(str: string): BlockType;
declare class VList {
    children: VNode[];
    anchor: Node | undefined;
    parentEl?: HTMLElement | undefined;
    isOnlyChild?: boolean | undefined;
    constructor(children: VNode[]);
    mount(parent: HTMLElement, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement | undefined): void;
    moveBeforeVNode(other: VList | null, afterNode: Node | null): void;
    patch(other: VList, withBeforeRemove: boolean): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node | undefined;
    toString(): string;
}
declare function list(children: VNode[]): VNode<VList>;
declare class VMulti {
    children: (VNode | undefined)[];
    anchors?: Node[] | undefined;
    parentEl?: HTMLElement | undefined;
    isOnlyChild?: boolean | undefined;
    constructor(children: (VNode | undefined)[]);
    mount(parent: HTMLElement, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement | undefined): void;
    moveBeforeVNode(other: VMulti | null, afterNode: Node | null): void;
    patch(other: VMulti, withBeforeRemove: boolean): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node | undefined;
    toString(): string;
}
declare function multi(children: (VNode | undefined)[]): VNode<VMulti>;
declare class VText {
    text: string | String;
    parentEl?: HTMLElement | undefined;
    el?: any;
    constructor(text: string | String);
    mount(parent: HTMLElement, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement | undefined): void;
    moveBeforeVNode(other: VText | null, afterNode: Node | null): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node;
    patch(other: VText): void;
    toString(): string | String;
}
declare function text(str: string | String): VNode<VText>;
declare class VHtml {
    html: string;
    parentEl?: HTMLElement | undefined;
    content: ChildNode[];
    constructor(html: string);
    mount(parent: HTMLElement, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement | undefined): void;
    moveBeforeVNode(other: VHtml | null, afterNode: Node | null): void;
    patch(other: VHtml): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node;
    toString(): string;
}
declare function html(str: string): VNode<VHtml>;
export type MountTarget = HTMLElement | ShadowRoot;
export interface VNode<T = any> {
    mount(parent: MountTarget, afterNode: Node | null): void;
    moveBeforeDOMNode(node: Node | null, parent?: MountTarget): void;
    moveBeforeVNode(other: T | null, afterNode: Node | null): void;
    patch(other: T, withBeforeRemove: boolean): void;
    beforeRemove(): void;
    remove(): void;
    firstNode(): Node | undefined;
    el?: undefined | HTMLElement | Text;
    parentEl?: undefined | HTMLElement;
    isOnlyChild?: boolean | undefined;
    key?: any;
}
export type BDom = VNode<any>;
declare function mount(vnode: VNode, fixture: MountTarget, afterNode?: Node | null): void;
declare function patch(vnode1: VNode, vnode2: VNode, withBeforeRemove?: boolean): void;
declare function remove(vnode: VNode, withBeforeRemove?: boolean): void;
export declare class OwlError extends Error {
    cause?: any;
}
declare const STATUS: {
    readonly NEW: 0;
    readonly MOUNTED: 1;
    readonly CANCELLED: 2;
    readonly DESTROYED: 3;
};
export type StatusValue = (typeof STATUS)[keyof typeof STATUS];
export type Callback = (...args: any[]) => void;
/**
 * Creates a batched version of a callback so that all calls to it in the same
 * microtick will only call the original callback once.
 *
 * @param callback the callback to batch
 * @returns a batched version of the original callback
 */
export declare function batched(callback: Callback): Callback;
export interface ReactiveValue<TRead, TWrite = TRead> {
    (): TRead;
    /**
     * Update the value of the reactive with a new value. If the new value is different
     * from the previous values, all computations that depends on this reactive will
     * be invalidated, and effects will rerun.
     */
    set(nextValue: TWrite): void;
}
declare enum ComputationState {
    EXECUTED = 0,
    STALE = 1,
    PENDING = 2
}
export interface Atom<T = any> {
    observers: Set<ComputationAtom>;
    value: T;
}
export interface ComputationAtom<T = any> extends Atom<T> {
    compute: () => T;
    isDerived: boolean;
    sources: Set<Atom>;
    state: ComputationState;
}
export declare function untrack<T>(fn: (...args: any[]) => T): T;
export interface ResourceOptions<T> {
    name?: string;
    validation?: T;
}
export interface ResourceAddOptions {
    sequence?: number;
}
export declare class Resource<T> {
    private _items;
    private _name?;
    private _validation?;
    constructor(options?: ResourceOptions<T>);
    items: ReactiveValue<T[], T[]>;
    add(item: T, options?: ResourceAddOptions): Resource<T>;
    delete(item: T): Resource<T>;
    has(item: T): boolean;
    use(item: T, options?: ResourceAddOptions): Resource<T>;
}
export interface PluginConstructor {
    new (...args: any[]): Plugin$1;
    id: string;
}
declare class Plugin$1 {
    private static _shadowId;
    static get id(): string;
    static set id(shadowId: string);
    __owl__: PluginManager;
    constructor(manager: PluginManager);
    setup(): void;
}
export interface PluginManagerOptions {
    parent?: PluginManager | null;
    config?: Record<string, any>;
}
declare class PluginManager extends Scope {
    config: Record<string, any>;
    plugins: Record<string, Plugin$1>;
    ready: Promise<void>;
    constructor(app: any, options?: PluginManagerOptions);
    destroy(): void;
    getPluginById<T extends Plugin$1>(id: string): T | null;
    getPlugin<T extends PluginConstructor>(pluginConstructor: T): InstanceType<T> | null;
    startPlugin<T extends PluginConstructor>(pluginConstructor: T): InstanceType<T> | null;
    startPlugins(pluginConstructors: PluginConstructor[]): void;
}
/**
 * Returns the active scope. Throws if no scope is active — use this inside
 * hooks and setup functions where the caller is expected to be in a scope.
 */
export declare function useScope(): Scope;
export declare abstract class Scope {
    app: any;
    pluginManager: PluginManager;
    status: StatusValue;
    computations: ComputationAtom[];
    willStart: Array<() => any>;
    private _controller;
    private _destroyCbs;
    constructor(app: any);
    /**
     * Pushes this scope on the stack for the duration of `callback`. Any code
     * executed inside `callback` can reach this scope via `useScope()`.
     */
    run<T>(callback: () => T): T;
    /**
     * An AbortSignal tied to this scope's lifetime. If the scope is already
     * dead, returns a pre-aborted signal. Lazily allocates an AbortController
     * on first access.
     */
    get abortSignal(): AbortSignal;
    /**
     * Awaits `p`, throwing an AbortError if the scope is dead before or after
     * the await. Unlike `until(signal, p)`, this does not allocate an
     * AbortController — status checks are sufficient for guarding between
     * awaits.
     */
    until<T>(p: Promise<T>): Promise<T>;
    /**
     * Registers a callback to run when the scope is destroyed. If the scope is
     * already destroyed, the callback is invoked immediately.
     */
    onDestroy(cb: () => void): void;
    /**
     * Marks the scope as cancelled and aborts its signal. Used when an entity is
     * abandoned before it reaches the MOUNTED state. Subclasses may override to
     * extend the behavior (e.g. ComponentNode recurses to children).
     */
    cancel(): void;
    /**
     * Aborts the scope's signal, runs all registered onDestroy callbacks in
     * reverse registration order, disposes any computations attached to this
     * scope, and transitions status to DESTROYED. Callbacks run *before* the
     * status transition so they can still observe the pre-destroyed state
     * (matching the prior onWillDestroy contract). Errors in callbacks are
     * routed to `reportError`.
     */
    finalize(reportError: (e: unknown) => void): void;
    /**
     * Wrapper applied to lifecycle callbacks before they are stored. The base
     * implementation prepends the scope as the first argument, so every
     * lifecycle callback receives the scope it was registered in.
     * ComponentNode overrides to additionally bind `this` to the component and,
     * in dev mode, to rename the bound function so the hook shows up as
     * `ComponentName.hookName` in stack traces.
     */
    decorate(fn: Function, _hookName: string): Function;
}
/**
 * Returns the scope currently active on the stack, or null if none. Prefer
 * `useScope()` in hook-like code that expects to be called inside a scope;
 * reach for `getScope()` only when the absence of a scope is meaningful.
 */
export declare function getScope(): Scope | null;
export type Target = object;
export type Reactive<T extends Target> = T;
/**
 * Mark an object or array so that it is ignored by the reactivity system
 *
 * @param value the value to mark
 * @returns the object itself
 */
export declare function markRaw<T extends Target>(value: T): T;
/**
 * Given a proxy objet, return the raw (non proxy) underlying object
 *
 * @param value a proxy value
 * @returns the underlying value
 */
export declare function toRaw<T extends Target, U extends Reactive<T>>(value: U | T): T;
/**
 * Wraps an object so it behaves like a signal, but with the familiar
 * property-access API: instead of `count()` / `count.set(n)`, you write
 * `state.count` and `state.count = n`. Reading and writing the proxy
 * transparently looks and feels like reading and writing the original object.
 *
 * Reactivity is nested: reading a property that holds another object/array
 * returns a proxy for that value too, recursively. Arrays, Maps, Sets, and
 * WeakMaps are also wrapped, so `state.items.push(x)` or `state.map.set(k, v)`
 * notify subscribers the same way property writes do.
 *
 * Subscriptions are only created when a read happens *while a computation is
 * active* — i.e. inside a component's render, or inside an `effect`,
 * `computed`, or `asyncComputed`. Reading the proxy from a plain function
 * with no surrounding computation just returns the value without subscribing
 * anything.
 *
 * @param target the object to make reactive
 * @returns a proxy that tracks reads/writes against `target`
 */
export declare function proxy<T extends Target>(target: T): T;
export interface Signal<T> extends ReactiveValue<T> {
    /**
     * Update the value of the signal with a new value. If the new value is different
     * from the previous values, all computations that depends on this signal will
     * be invalidated, and effects will rerun.
     */
    set(nextValue: T): void;
}
export interface SignalOptions<T> {
    type?: T;
}
declare function triggerSignal(signal: Signal<any>): void;
declare function signalArray<T>(initialValue: T[]): Signal<T[]>;
declare function signalArray<T>(initialValue: NoInfer<T>[], options: SignalOptions<T>): Signal<T[]>;
declare function signalObject<T extends Record<PropertyKey, any>>(initialValue: T): Signal<T>;
declare function signalObject<T extends Record<PropertyKey, any>>(initialValue: NoInfer<T>, options: SignalOptions<T>): Signal<T>;
export interface MapSignalOptions<K, V> {
    name?: string;
    keyType?: K;
    valueType?: V;
}
declare function signalMap<K, V>(initialValue: Map<K, V>): Signal<Map<K, V>>;
declare function signalMap<K, V>(initialValue: NoInfer<Map<K, V>>, options: MapSignalOptions<K, V>): Signal<Map<K, V>>;
declare function signalSet<T>(initialValue: Set<T>): Signal<Set<T>>;
declare function signalSet<T>(initialValue: Set<NoInfer<T>>, options: SignalOptions<T>): Signal<Set<T>>;
export declare function signal<T>(value: T): Signal<T>;
export declare function signal<T>(value: NoInfer<T>, options: SignalOptions<T>): Signal<T>;
export declare namespace signal {
    var trigger: typeof triggerSignal;
    var Array: typeof signalArray;
    var Map: typeof signalMap;
    var Object: typeof signalObject;
    var Set: typeof signalSet;
}
export interface ComputedOptions<TWrite> {
    set?(value: TWrite): void;
}
export declare function computed<TRead, TWrite = TRead>(getter: () => TRead, options?: ComputedOptions<TWrite>): ReactiveValue<TRead, TWrite>;
export declare function effect<T>(fn: () => T): () => void;
export interface AsyncComputedContext {
    readonly abortSignal: AbortSignal;
}
export interface AsyncComputedOptions<T> {
    initial?: T;
}
export interface AsyncComputed<T> {
    (): T | undefined;
    loading(): boolean;
    error(): Error | null;
    refresh(): void;
    dispose(): void;
}
/**
 * @experimental The exact API is subject to change in future versions.
 */
export declare function asyncComputed<T>(fetcher: (ctx: AsyncComputedContext) => Promise<T>, options?: AsyncComputedOptions<T>): AsyncComputed<T>;
export interface ValidationIssue {
    message: string;
    path?: string;
    received?: any;
    [K: string]: any;
}
export declare function assertType(value: any, validation: any, errorMessage?: string): void;
export declare function validateType(value: any, validation: any): ValidationIssue[];
export type Constructor<T = any> = {
    new (...args: any[]): T;
};
export type GetOptionalEntries<T> = {
    [K in keyof T as K extends `${infer P}?` ? P : never]?: T[K];
};
export type GetRequiredEntries<T> = {
    [K in keyof T as K extends `${string}?` ? never : K]: T[K];
};
export type PrettifyShape<T> = T extends Function ? T : {
    [K in keyof T]: T[K];
};
export type ResolveOptionalEntries<T> = PrettifyShape<GetRequiredEntries<T> & GetOptionalEntries<T>>;
export type KeyedObject<K extends string[]> = {
    [P in K[number]]: any;
};
export type ResolveShapedObject<T extends {}> = PrettifyShape<ResolveOptionalEntries<T>>;
export type ResolveObjectType<T extends {}> = ResolveShapedObject<T extends string[] ? KeyedObject<T> : T>;
export type UnionToIntersection<U> = (U extends any ? (_: U) => any : never) extends (_: infer I) => void ? I : never;
declare function constructorType<T extends Constructor>(constructor: T): T;
export type LiteralTypes = number | string | boolean | null | undefined;
export interface RegistryOptions<T> {
    name?: string;
    validation?: T;
}
export interface RegistryAddOptions extends ResourceAddOptions {
    force?: boolean;
}
export declare class Registry<T> {
    private _map;
    private _name;
    private _validation?;
    constructor(options?: RegistryOptions<T>);
    entries: ReactiveValue<[
        string,
        T
    ][], [
        string,
        T
    ][]>;
    items: ReactiveValue<T[], T[]>;
    addById<U extends {
        id: string;
    } & T>(item: U, options?: RegistryAddOptions): Registry<T>;
    add(key: string, value: T, options?: RegistryAddOptions): Registry<T>;
    get(key: string, defaultValue?: T): T;
    delete(key: string): void;
    has(key: string): boolean;
    use(key: string, value: T, options?: RegistryAddOptions): Registry<T>;
    useById<U extends {
        id: string;
    } & T>(item: U, options?: RegistryAddOptions): Registry<T>;
}
/**
 * Creates a reactive effect bound to the surrounding component or plugin.
 * Equivalent to `onWillDestroy(effect(fn))`: the effect runs once immediately,
 * re-runs whenever any reactive value (signal, computed, proxy property) read
 * during its execution changes, and is disposed when the owning scope is
 * destroyed. If the callback returns a function, that function is called as
 * cleanup before each re-run and on disposal.
 */
export declare function useEffect(fn: Parameters<typeof effect>[0]): void;
/**
 * Adds an event listener to a target and automatically removes it when the
 * surrounding component or plugin is destroyed.
 *
 * `target` can be either an `EventTarget` (the listener is attached
 * immediately) or a `Signal<EventTarget | null>` such as a `t-ref` (the
 * listener is attached through a `useEffect` and re-attaches when the signal's
 * value changes; nothing is attached while the signal is null).
 *
 * Example — close a menu when the user clicks anywhere on `window`:
 *   useListener(window, "click", () => this.close());
 */
export declare function useListener(target: EventTarget | Signal<EventTarget | null>, eventName: string, handler: EventListener, eventParams?: AddEventListenerOptions): void;
export declare function onWillStart(fn: (scope: Scope) => Promise<void> | void | any): void;
export declare function onWillDestroy(fn: (scope: Scope) => void | any): void;
export type PluginInstance<T extends PluginConstructor> = Omit<InstanceType<T>, "setup">;
export declare function plugin<T extends PluginConstructor>(pluginType: T): PluginInstance<T>;
export declare function config<T = any>(key: string): T;
export declare function config<T>(key: string, type: T): T;
export declare function config<T>(key: string, type: T, defaultValue: T): T;
export declare class EventBus extends EventTarget {
    trigger(name: string, payload?: any): void;
}
declare class Markup extends String {
}
export declare function htmlEscape(str: any): Markup;
export declare function markup(strings: TemplateStringsArray, ...placeholders: unknown[]): Markup;
export declare function markup(value: string): Markup;
declare class Fiber {
    node: ComponentNode;
    bdom: BDom | null;
    root: RootFiber | null;
    parent: Fiber | null;
    children: Fiber[];
    appliedToDom: boolean;
    deep: boolean;
    childrenMap: ComponentNode["children"];
    constructor(node: ComponentNode, parent: Fiber | null);
    render(): void;
}
declare class RootFiber extends Fiber {
    counter: number;
    willPatch: Fiber[];
    patched: Fiber[];
    mounted: Fiber[];
    locked: boolean;
    complete(): void;
    setCounter(newValue: number): void;
}
export type Position = "first-child" | "last-child";
export interface MountOptions {
    position?: Position;
    afterNode?: Node | null;
}
declare class MountFiber extends RootFiber {
    target: MountTarget | null;
    position: Position;
    afterNode: Node | null;
    prepared: boolean;
    onPrepared: (() => void) | null;
    constructor(node: ComponentNode, target: MountTarget | null, options?: MountOptions);
    complete(): void;
    commit(target: MountTarget, options?: MountOptions): void;
    private _mount;
}
export type LifecycleHook = Function;
declare class ComponentNode extends Scope implements VNode<ComponentNode> {
    fiber: Fiber | null;
    component: Component;
    bdom: BDom | null;
    componentName: string;
    forceNextRender: boolean;
    parentKey: string | null;
    props: Record<string, any>;
    defaultProps: Record<string, any> | null;
    renderFn: Function;
    parent: ComponentNode | null;
    children: {
        [key: string]: ComponentNode;
    };
    willUpdateProps: LifecycleHook[];
    willUnmount: LifecycleHook[];
    mounted: LifecycleHook[];
    willPatch: LifecycleHook[];
    patched: LifecycleHook[];
    signalComputation: ComputationAtom;
    constructor(C: ComponentConstructor, props: Record<string, any>, app: App, parent: ComponentNode | null, parentKey: string | null);
    decorate(f: Function, hookName: string): Function;
    initiateRender(fiber: Fiber | MountFiber): Promise<void>;
    render(deep: boolean): Promise<void>;
    cancel(): void;
    _cancel(): void;
    destroy(): void;
    _destroy(): void;
    /**
     * Finds a child that has dom that is not yet updated, and update it. This
     * method is meant to be used only in the context of repatching the dom after
     * a mounted hook failed and was handled.
     */
    updateDom(): void;
    firstNode(): Node | undefined;
    mount(parent: HTMLElement, anchor: ChildNode): void;
    moveBeforeDOMNode(node: Node | null, parent?: HTMLElement): void;
    moveBeforeVNode(other: ComponentNode | null, afterNode: Node | null): void;
    patch(): void;
    _patch(): void;
    beforeRemove(): void;
    remove(): void;
}
export interface StaticComponentProperties {
    template: string;
    components?: {
        [componentName: string]: ComponentConstructor;
    };
}
export interface ComponentConstructor extends StaticComponentProperties {
    new (node: ComponentNode): Component;
}
export declare class Component {
    static template: string;
    __owl__: ComponentNode;
    constructor(node: ComponentNode);
    setup(): void;
}
declare const isProps: unique symbol;
export type WithDefaults<T, D> = T & Required<D>;
export type Props<T extends {}> = T & {
    [isProps]: true;
};
export type GetPropsDefaults<T extends object> = PrettifyShape<GetOptionalEntries<T>>;
export type GetPropsWithOptionals<T> = T extends Props<infer P> ? (P extends WithDefaults<infer R, any> ? R : P) : never;
export type GetProps<T> = {
    [K in keyof T]: T[K] extends {
        [isProps]: true;
    } ? (x: GetPropsWithOptionals<T[K]>) => void : never;
}[keyof T] extends (x: infer I) => void ? {
    [K in keyof I]: I[K];
} : never;
export declare function props(): Props<Record<string, any>>;
export declare function props<const Keys extends string[]>(keys: Keys): Props<ResolveObjectType<Keys>>;
export declare function props<const Keys extends string[], Defaults>(keys: Keys, defaults: Defaults & GetPropsDefaults<KeyedObject<Keys>>): Props<WithDefaults<ResolveObjectType<Keys>, Defaults>>;
export declare function props<Shape extends {}>(shape: Shape): Props<ResolveObjectType<Shape>>;
export declare function props<Shape extends {}, Defaults>(shape: Shape, defaults: Defaults & GetPropsDefaults<Shape>): Props<WithDefaults<ResolveObjectType<Shape>, Defaults>>;
declare class Scheduler {
    static requestAnimationFrame: (callback: FrameRequestCallback) => number;
    tasks: Set<RootFiber>;
    requestAnimationFrame: Window["requestAnimationFrame"];
    frame: number;
    delayedRenders: Fiber[];
    cancelledNodes: Set<ComponentNode>;
    processing: boolean;
    constructor();
    addFiber(fiber: Fiber): void;
    scheduleDestroy(node: ComponentNode): void;
    /**
     * Process all current tasks. This only applies to the fibers that are ready.
     * Other tasks are left unchanged.
     */
    flush(): void;
    processTasks(): void;
}
export interface TemplateSetConfig {
    dev?: boolean;
    translatableAttributes?: string[];
    translateFn?: (s: string, translationCtx: string) => string;
    templates?: string | Document | Record<string, string | TemplateFunction>;
    getTemplate?: (s: string) => Element | Function | string | void;
    customDirectives?: CustomDirectives;
    globalValues?: object;
}
export declare class TemplateSet {
    static registerTemplate(name: string, fn: TemplateFunction): void;
    dev: boolean;
    rawTemplates: typeof globalTemplates;
    templates: {
        [name: string]: Template;
    };
    getRawTemplate?: (s: string) => Element | Function | string | void;
    translateFn?: (s: string, translationCtx: string) => string;
    translatableAttributes?: string[];
    customDirectives: CustomDirectives;
    runtimeUtils: object;
    hasGlobalValues: boolean;
    constructor(config?: TemplateSetConfig);
    addTemplate(name: string, template: string | Element | TemplateFunction): void;
    addTemplates(xml: string | Document): void;
    getTemplate(name: string): Template;
    private _compileTemplate;
    private _parseXML;
}
export declare const globalTemplates: {
    [key: string]: string | Element | TemplateFunction;
};
export declare function xml(...args: Parameters<typeof String.raw>): string;
export declare namespace xml {
    var nextId: number;
}
declare function validateTarget(target: HTMLElement | ShadowRoot): void;
export declare function whenReady(fn?: any): Promise<void>;
export type ComponentInstance<C extends ComponentConstructor> = C extends new (...args: any) => infer T ? T : never;
export interface RootConfig<P> {
    props?: P;
}
export interface AppConfig extends TemplateSetConfig {
    name?: string;
    plugins?: PluginConstructor[] | Resource<PluginConstructor>;
    config?: Record<string, any>;
    test?: boolean;
}
export interface Root<T extends ComponentConstructor> {
    node: ComponentNode;
    promise: Promise<ComponentInstance<T>>;
    prepare(): Promise<void>;
    mount(target: MountTarget, options?: MountOptions): Promise<ComponentInstance<T>>;
    destroy(): void;
}
export declare class App extends TemplateSet {
    static validateTarget: typeof validateTarget;
    static apps: Set<App>;
    static version: string;
    name: string;
    scheduler: Scheduler;
    roots: Set<Root<any>>;
    pluginManager: PluginManager;
    destroyed: boolean;
    constructor(config?: AppConfig);
    createRoot<T extends ComponentConstructor>(Root: T, config?: RootConfig<GetProps<ComponentInstance<T>>>): Root<T>;
    destroy(): void;
    _handleError(error: any): void;
}
declare function mount$1<T extends ComponentConstructor>(C: T, target: MountTarget, config?: AppConfig & RootConfig<GetProps<ComponentInstance<T>>> & MountOptions): Promise<ComponentInstance<T>>;
export declare class ErrorBoundary extends Component {
    static template: string;
    props: Props<WithDefaults<{
        error?: ReactiveValue<any, any> | undefined;
    }, {
        error: Signal<any>;
    }>>;
    setup(): void;
}
export declare class Portal extends Component {
    static template: string;
    props: Props<{
        slots: {
            default: any;
        };
        target: any;
    }>;
    setup(): void;
}
export declare class Suspense extends Component {
    static template: string;
    props: Props<{
        slots: {
            default: any;
            fallback?: any;
        };
    }>;
    private prepared;
    private mounted;
    private subRootMounted;
    setup(): void;
}
export declare function prop<T = any>(key: string): T;
export declare function prop<T>(key: string, type: T): T;
export declare function prop<T>(key: string, type: T, defaultValue: T): T;
export type STATUS_DESCR = "new" | "started" | "mounted" | "cancelled" | "destroyed";
declare function status$1(entity: Component | Plugin$1): STATUS_DESCR;
export declare const useApp: () => App;
export declare function onWillUpdateProps(fn: (nextProps: any, scope: ComponentNode) => Promise<void> | void | any): void;
export declare function onMounted(fn: (scope: ComponentNode) => void | any): void;
export declare function onWillPatch(fn: (scope: ComponentNode) => any | void): void;
export declare function onPatched(fn: (scope: ComponentNode) => void | any): void;
export declare function onWillUnmount(fn: (scope: ComponentNode) => void | any): void;
export type OnErrorCallback = (error: any) => void | any;
export declare function onError(callback: OnErrorCallback): void;
declare function componentType(): typeof Component;
export declare const types: {
    component: typeof componentType;
    and: <T extends any[]>(types: T) => UnionToIntersection<T[number]>;
    any: () => any;
    array: {
        (): any[];
        <T>(): T[];
        <T>(elementType: T): T[];
    };
    boolean: () => boolean;
    constructor: typeof constructorType;
    customValidator: <T>(type: T, validator: (value: T) => boolean, errorMessage?: string) => T;
    function: {
        (): (...parameters: any[]) => any;
        <const P extends any[]>(parameters: P): (...parameters: P) => void;
        <const P extends any[], R>(): (...parameters: P) => R;
        <const P extends any[], R>(parameters: P, result: R): (...parameters: P) => R;
    };
    instanceOf: <T extends Constructor>(constructor: T) => InstanceType<T>;
    literal: <const T extends LiteralTypes>(literal: T) => T;
    number: <T extends number = number>() => T;
    object: {
        (): Record<string, any>;
        <const Keys extends string[]>(keys: Keys): ResolveOptionalEntries<KeyedObject<Keys>>;
        <Shape extends {}>(): ResolveOptionalEntries<Shape>;
        <Shape extends {}>(shape: Shape): ResolveOptionalEntries<Shape>;
    };
    or: <T extends any[]>(types: T) => T[number];
    promise: {
        (): Promise<void>;
        <T>(type: T): Promise<T>;
    };
    record: {
        (): Record<PropertyKey, any>;
        <V>(valueType: V): Record<PropertyKey, V>;
    };
    ref: {
        (): HTMLElement | null;
        <T extends Constructor<HTMLElement>>(type: T): InstanceType<T> | null;
    };
    selection: <const T extends LiteralTypes>(literals: T[]) => T;
    signal: {
        (): ReactiveValue<any>;
        <T>(): ReactiveValue<T>;
        <T>(type: T): ReactiveValue<T>;
    };
    strictObject: {
        <const Keys extends string[]>(keys: Keys): ResolveOptionalEntries<KeyedObject<Keys>>;
        <Shape extends {}>(shape: Shape): ResolveOptionalEntries<Shape>;
    };
    string: <T extends string = string>() => T;
    tuple: <const T extends any[]>(types: T) => T;
};
export declare function providePlugins(pluginConstructors: PluginConstructor[] | Resource<PluginConstructor>, config?: Record<string, any>): void;
export declare const blockDom: {
    config: {
        shouldNormalizeDom: boolean;
        mainEventHandler: (data: any, ev: Event, currentTarget?: EventTarget | null) => boolean;
    };
    mount: typeof mount;
    patch: typeof patch;
    remove: typeof remove;
    list: typeof list;
    multi: typeof multi;
    text: typeof text;
    toggler: typeof toggler;
    createBlock: typeof createBlock;
    html: typeof html;
};
export declare const __info__: Record<string, string>;

export {
    Plugin$1 as Plugin,
    mount$1 as mount,
    status$1 as status,
};

export {};
