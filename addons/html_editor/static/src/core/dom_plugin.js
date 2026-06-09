import { Plugin } from "../plugin";
import { closestBlock, isBlock } from "../utils/blocks";
import {
    cleanTrailingBR,
    fillEmpty,
    fillShrunkPhrasingParent,
    makeContentsInline,
    removeClass,
    removeStyle,
    unwrapContents,
} from "../utils/dom";
import {
    allowsParagraphRelatedElements,
    isContentEditable,
    isEmptyBlock,
    isListElement,
    isListItemElement,
    isParagraphRelatedElement,
    isSelfClosingElement,
    isShrunkBlock,
    isEditorTab,
    isPhrasingContent,
    isVisible,
    getDeepestEditablePosition,
    isEditionBoundary,
    isProtecting,
    isProtected,
    isUnprotecting,
} from "../utils/dom_info";
import {
    childNodes,
    children,
    closestElement,
    descendants,
    firstLeaf,
    getConnectedParents,
    lastLeaf,
} from "../utils/dom_traversal";
import { FONT_SIZE_CLASSES, TEXT_STYLE_CLASSES } from "../utils/formatting";
import { childNodeIndex, nodeSize, rightPos } from "../utils/position";
import { normalizeCursorPosition, callbacksForCursorUpdate } from "@html_editor/utils/selection";
import {
    baseContainerGlobalSelector,
    createBaseContainer,
} from "@html_editor/utils/base_container";
import { isHtmlContentSupported } from "@html_editor/core/selection_plugin";
import { getContent } from "../../tests/_helpers/selection";

const printNode = (node, inContext = true) => {
    const isEmptyText = (node) =>
        node.nodeType === Node.TEXT_NODE &&
        node.textContent.replace(/[\s\u200B\u00A0\uFEFF]/g, "") === "";
    let content = "";
    if (node.nodeType === Node.TEXT_NODE) {
        if (inContext && !node.textContent) {
            const next = node.nextSibling;
            const prev = node.previousSibling;
            if (next && (!isEmptyText(next) || !prev || isEmptyText(prev))) {
                return `text node before ${printNode(next, false)}`;
            }
            if (prev) {
                return `text node after ${printNode(prev, false)}`;
            }
            const parent = node.parentElement;
            if (parent) {
                return `text node in ${printNode(parent, false)}`;
            }
        }
        content = `"${node.textContent}"`;
    } else if (node === this.editable) {
        content = node.innerHTML;
    } else {
        content = node.outerHTML;
    }
    return content
        .replaceAll("\u200B", "\\u200B")
        .replaceAll("\u00A0", "\\u00A0")
        .replaceAll("\uFEFF", "\\uFEFF");
};
const printNodes = (nodes, asList = false) =>
    (nodes.length > 0 && asList ? "- " : "") +
    nodes.map((n) => printNode(n, false)).join(asList ? "\n- " : "");

/**
 * @typedef {Object} DomShared
 * @property { DomPlugin['insert'] } insert
 * @property { DomPlugin['copyAttributes'] } copyAttributes
 * @property { DomPlugin['canSetBlock'] } canSetBlock
 * @property { DomPlugin['setBlock'] } setBlock
 * @property { DomPlugin['setTagName'] } setTagName
 * @property { DomPlugin['removeSystemProperties'] } removeSystemProperties
 */

/**
 * @typedef {((insertedNodes: Node[]) => void)[]} on_inserted_handlers
 * @typedef {((el: HTMLElement) => void)[]} on_will_set_tag_handlers
 * @typedef {((nodesToInsert: Node[]) => container)[]} on_will_insert_handlers
 *
 * @typedef {((fragment: DocumentFragment) => DocumentFragment)[]} fragment_to_insert_processors
 * @typedef {((nodeToInsert: Node, reference: HTMLElement) => Node)[]} node_to_insert_processors
 * @typedef {((element: HTMLElement, isFirst: boolean) => Element)[]} element_to_isolate_processors
 *
 * @typedef {((el: HTMLElement) => boolean | void)[]} are_inlines_allowed_at_root_predicates
 * @typedef {((parent: HTMLElement, blockToInsert: HTMLElement) => boolean | void)[]} is_parent_compatible_for_insertion_predicates
 * @typedef {((referenceBlock: HTMLElement, blockToInsert: HTMLElement) => boolean | void)[]} is_boundary_insertion_block_mergeable_predicates
 *
 * @typedef {string[]} system_attributes
 * @typedef {string[]} system_classes
 * @typedef {string[]} system_style_properties
 */

export class DomPlugin extends Plugin {
    static id = "dom";
    static dependencies = ["baseContainer", "selection", "history", "split", "delete", "lineBreak"];
    static shared = [
        "insert",
        "copyAttributes",
        "canSetBlock",
        "setBlock",
        "setTagName",
        "removeSystemProperties",
        "wrapInlinesInBlocks",
    ];
    /** @type {import("plugins").EditorResources} */
    resources = {
        user_commands: [
            {
                id: "setTag",
                run: this.setBlock.bind(this),
                isAvailable: isHtmlContentSupported,
            },
        ],
        /** Handlers */
        clean_for_save_processors: (root) => {
            this.removeEmptyClassAndStyleAttributes(root);
        },
        clipboard_content_processors: this.removeEmptyClassAndStyleAttributes.bind(this),
        is_functional_empty_node_predicates: (node) => {
            if (isSelfClosingElement(node) || isEditorTab(node)) {
                return true;
            }
        },
    };

    setup() {
        this.systemClasses = this.getResource("system_classes");
        this.systemAttributes = this.getResource("system_attributes");
        this.systemStyleProperties = this.getResource("system_style_properties");
        this.systemPropertiesSelector = [
            ...this.systemClasses.map((className) => `.${className}`),
            ...this.systemAttributes.map((attr) => `[${attr}]`),
            ...this.systemStyleProperties.map((prop) => `[style*="${prop}"]`),
        ].join(",");
    }

    // Shared

    /**
     * Wrap inline children nodes in Blocks, optionally updating cursors for
     * later selection restore. A paragraph is used for phrasing node, and a div
     * is used otherwise.
     *
     * @param {HTMLElement} element - block element
     * @param {Cursors} [cursors]
     */
    wrapInlinesInBlocks(
        element,
        { baseContainerNodeName = "P", cursors = { update: () => {} } } = {}
    ) {
        // Helpers to manipulate preserving selection.
        const wrapInBlock = (node, cursors) => {
            const nextSibling = node.nextSibling;
            const parent = node.parentElement;
            let block;
            if (isPhrasingContent(node)) {
                block = createBaseContainer(baseContainerNodeName, node.ownerDocument, [node]);
            } else {
                block = node.ownerDocument.createElement("DIV");
                node.remove();
                block.append(node);
            }
            cursors.update(callbacksForCursorUpdate.append(block, node));
            cursors.update(callbacksForCursorUpdate.before(node, block));
            nextSibling ? nextSibling.before(block) : parent.append(block);
            return block;
        };
        const appendToCurrentBlock = (currentBlock, node, cursors) => {
            if (currentBlock.matches(baseContainerGlobalSelector) && !isPhrasingContent(node)) {
                const block = currentBlock.ownerDocument.createElement("DIV");
                cursors.update(callbacksForCursorUpdate.before(currentBlock, block));
                currentBlock.before(block);
                for (const child of childNodes(currentBlock)) {
                    cursors.update(callbacksForCursorUpdate.append(block, child));
                    block.append(child);
                }
                cursors.update(callbacksForCursorUpdate.remove(currentBlock));
                currentBlock.remove();
                currentBlock = block;
            }
            cursors.update(callbacksForCursorUpdate.append(currentBlock, node));
            currentBlock.append(node);
            return currentBlock;
        };
        const removeNode = (node, cursors) => {
            cursors.update(callbacksForCursorUpdate.remove(node));
            node.remove();
        };

        const children = childNodes(element);
        const visibleNodes = new Set(children.filter(isVisible));

        let currentBlock;
        let shouldBreakLine = true;
        for (const node of children) {
            if (isBlock(node)) {
                shouldBreakLine = true;
            } else if (
                !visibleNodes.has(node) &&
                !this.getResource("unremovable_node_predicates").some((predicate) =>
                    predicate(node)
                )
            ) {
                removeNode(node, cursors);
            } else if (node.nodeName === "BR") {
                if (shouldBreakLine) {
                    wrapInBlock(node, cursors);
                } else {
                    // BR preceded by inline content: discard it and make sure
                    // next inline goes in a new Block
                    removeNode(node, cursors);
                    shouldBreakLine = true;
                }
            } else if (shouldBreakLine) {
                currentBlock = wrapInBlock(node, cursors);
                shouldBreakLine = false;
            } else {
                currentBlock = appendToCurrentBlock(currentBlock, node, cursors);
            }
        }
    }

    /**
     * @param {string | DocumentFragment | Element | null} content
     */
    insert(content) {
        if (!content) {
            return;
        }

        console.log(
            "dom:",
            getContent(this.editable)
                .replaceAll("\u200B", "\\u200B")
                .replaceAll("\u00A0", "\\u00A0")
                .replaceAll("\uFEFF", "\\uFEFF")
        );
        // Delete any selected content before inserting.
        if (!this.dependencies.selection.getEditableSelection().isCollapsed) {
            this.dependencies.delete.deleteSelection();
            console.log("deleted the selection");
            console.log(
                "dom:",
                getContent(this.editable)
                    .replaceAll("\u200B", "\\u200B")
                    .replaceAll("\u00A0", "\\u00A0")
                    .replaceAll("\uFEFF", "\\uFEFF")
            );
        }

        // Prepare the content for insertion.

        const nodesToInsert = this.prepareContentForInsertion(content);
        if (!nodesToInsert.length) {
            return nodesToInsert;
        }

        // Insert the content.

        this.trigger("on_will_insert_handlers", nodesToInsert);
        let insertedContent = this.insertPreparedContent(nodesToInsert);
        this.trigger("on_inserted_handlers", insertedContent);

        // Clean up.

        for (const parent of getConnectedParents(insertedContent)) {
            // Remove empty text nodes.
            const treeWalker = this.document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            while (treeWalker.nextNode()) {
                if (!treeWalker.currentNode.textContent) {
                    treeWalker.currentNode.remove();
                }
            }
            // Remove trailing line breaks.
            // TODO AGE: instead, call cleanTrailingBR on the previously
            // inserted node (we already deal with the reference).
            if (
                !isProtecting(parent) &&
                !(isProtected(parent) && !isUnprotecting(parent)) &&
                parent.isContentEditable
            ) {
                cleanTrailingBR(parent);
            }
        }

        // Restore the cursor.

        insertedContent = insertedContent.filter((node) => node.isConnected);
        if (insertedContent.length) {
            const lastInsertedNode = insertedContent.at(-1);
            let lastPosition =
                isParagraphRelatedElement(lastInsertedNode) ||
                isListItemElement(lastInsertedNode) ||
                isListElement(lastInsertedNode)
                    ? rightPos(lastLeaf(lastInsertedNode))
                    : rightPos(lastInsertedNode);
            lastPosition = normalizeCursorPosition(lastPosition[0], lastPosition[1], "right");
            if (
                !this.config.allowInlineAtRoot &&
                isEditionBoundary(lastPosition[0], this.editable)
            ) {
                // Correct the position if it happens to be in the editable
                // root.
                lastPosition = getDeepestEditablePosition(...lastPosition);
            }
            this.dependencies.selection.setSelection(
                { anchorNode: lastPosition[0], anchorOffset: lastPosition[1] },
                { normalize: false }
            );
        }

        return insertedContent;
    }

    /**
     * Take content to insert and process it so it is ready to insert. Return a
     * list of nodes to insert.
     *
     * @param {string | DocumentFragment | Element | null} content
     * @returns {Node[]}
     */
    prepareContentForInsertion(content) {
        // A. Create the document fragment.
        // --------------------------------

        let fragment = this.document.createDocumentFragment();

        if (typeof content === "string") {
            console.log("preparing content for insertion:", content);
            fragment.textContent = content;
        } else {
            if (content.nodeType === Node.ELEMENT_NODE) {
                console.log(`preparing content for insertion: ${printNode(content)}`);
                this.processThrough("normalize_processors", content);
            } else {
                console.log(`preparing content for insertion: ${printNodes(childNodes(content))}`);
                for (const child of children(content)) {
                    this.processThrough("normalize_processors", child);
                }
            }
            fragment.replaceChildren(content);
        }

        // B. Process the fragment.
        // ------------------------

        fragment = this.processThrough("fragment_to_insert_processors", fragment);

        // In case the html inserted is all contained in a single root <p> or
        // <li> tag, we take the all content of the <p> or <li> and avoid
        // inserting the <p> or <li>.
        if (fragment.childElementCount === 1) {
            console.log("fragment has only one child element");
            const isCandidate = this.dependencies.baseContainer.isCandidateForBaseContainer(
                fragment.firstChild
            );
            let shouldUnwrap = false;
            if (isCandidate) {
                console.log("the fragment's first child is candidate for base container");
            } else {
                console.log("the fragment's first child is NOT candidate for base container");
                shouldUnwrap = this.loggedShouldUnwrap(fragment.firstChild);
                if (shouldUnwrap) {
                    console.log("the fragment's first child should be unwrapped");
                }
            }
            if (isCandidate || shouldUnwrap) {
                fragment.replaceChildren(...childNodes(fragment.firstElementChild));
                console.log("=> unwrap the first element child");
                console.log(`=> fragment: ${printNodes(childNodes(fragment))}`);
            } else {
                console.log(
                    "the fragment's first child is not candidate for base container and it shouldn't be unwrapped"
                );
            }
        }

        // Fill empty edge blocks to insert

        // TODO AGE: see if we can insert these just at the moment we need them
        // and remove them immediately after.
        // Empty blocks at the pasted fragment boundaries must contain a BR so
        // the browser can place the cursor inside them after insertion.
        const isInNonEditable = (node) =>
            !!closestElement(node, "[contenteditable]")?.contentEditable === "false";
        for (const leaf of [firstLeaf(fragment), lastLeaf(fragment)]) {
            if (isBlock(leaf) && !isInNonEditable(leaf)) {
                console.log(`filling empty leaf: ${printNode(leaf)}`);
                fillEmpty(leaf);
            }
        }

        console.log("DONE PREPARING");

        return childNodes(fragment);
    }

    /**
     * @param {Node[]} nodesToInsert
     * @returns {{
     *      context: {reference: Node, textNode?: Node, insertBefore: boolean},
     *      nodesToInsert: Node[],
     *      isolatedNodes: { start: Node[], end: [] },
     * }}
     */
    insertBoundaryContent(nodesToInsert) {
        const fragment = this.document.createDocumentFragment();
        fragment.replaceChildren(...nodesToInsert);

        const context = this.prepareInsertionContext();
        const isolatedNodes = { start: [], end: [] };

        const childElementCount = fragment.childElementCount;
        const elementsToIsolate = [];
        if (childElementCount > 1) {
            // Grab the content of the first/last child blocks and isolate it.
            for (const isFirst of [true, false]) {
                const { anchorNode, anchorOffset } =
                    this.dependencies.selection.getEditableSelection();
                const block = closestBlock(anchorNode);
                const isAtBlockBoundary = isFirst
                    ? firstLeaf(block) === anchorNode && anchorOffset === 0
                    : lastLeaf(block) === anchorNode && anchorOffset === nodeSize(anchorNode);
                const element = isFirst ? fragment.firstElementChild : fragment.lastElementChild;
                if (!isAtBlockBoundary && this.shouldUnwrap(element)) {
                    elementsToIsolate.push(
                        this.processThrough("element_to_isolate_processors", element, isFirst)
                    );
                    isolatedNodes[isFirst ? "start" : "end"].push(...unwrapContents(element));
                }
            }
        }
        if (!elementsToIsolate.length) {
            return { context, nodesToInsert, isolatedNodes };
        }

        const firstReference = context.reference;
        for (const child of context.insertBefore
            ? [...isolatedNodes.end].reverse()
            : [...isolatedNodes.end]) {
            context.reference[context.insertBefore ? "before" : "after"](child);
            context.reference = child;
        }
        context.reference = context.insertBefore ? isolatedNodes.end[0] : firstReference;
        for (const child of context.insertBefore
            ? [...isolatedNodes.start].reverse()
            : [...isolatedNodes.start]) {
            context.reference[context.insertBefore ? "before" : "after"](child);
            context.reference = child;
        }
        context.reference = isolatedNodes.start.at(-1);
        context.insertBefore = false;

        // If all the HTML has been isolated, we force a split of the parent
        // element to have the needed new line in the final result
        if (elementsToIsolate.length === 2) {
            if (this.dependencies.split.isSplittable(closestBlock(context.reference))) {
                const targetNode = context.reference.parentElement;
                const targetOffset = childNodeIndex(context.reference) + 1;
                this.dependencies.split.splitBlockNode({
                    targetNode,
                    targetOffset,
                });
            } else {
                const targetNode = context.reference;
                const targetOffset = context.insertBefore ? 0 : nodeSize(targetNode);
                this.dependencies.lineBreak.insertLineBreakNode({ targetNode, targetOffset });
            }
        }

        return { context, nodesToInsert: childNodes(fragment), isolatedNodes };
    }

    /**
     * Take a list of nodes to insert and insert them in the DOM at selection.
     * Return the list of inserted nodes.
     *
     * @param {Node[]} nodesToInsert
     * @returns {Node[]}
     */
    insertPreparedContent(nodesToInsert) {
        const insertedContent = [];
        const numberToInsert = nodesToInsert.length;
        console.log(`nodes to insert:\n${printNodes(nodesToInsert, true)}`);
        console.log(
            "dom:",
            getContent(this.editable)
                .replaceAll("\u200B", "\\u200B")
                .replaceAll("\u00A0", "\\u00A0")
                .replaceAll("\uFEFF", "\\uFEFF")
        );
        let reference;
        let didUnwrapPrevious = false;
        for (let index = 0; index < numberToInsert; index++) {
            let actionIndex = 1;
            const currentNode = nodesToInsert.shift();
            console.log(
                `%c${["I", "II", "III", "IV", "V"][index] || index}. ${printNode(currentNode)}`,
                "font-size: 1.5em; color: green"
            );
            let nodes = [currentNode];
            const startRef = reference;
            reference = this.getInsertionReference(reference);
            console.log(`${actionIndex++}) ref = ${printNode(reference)}`);
            let didUnwrap = false;
            const isOnly = numberToInsert === 1;
            const isLast = index === numberToInsert - 1;
            const isFirst = index === 0;
            if (isOnly || isLast || (isFirst && !this.oldIsAtStartOfBlock(reference))) {
                console.log(
                    `is ${isOnly ? "only" : isLast ? "last" : "first"} node to insert${
                        isFirst ? " (and reference is not at start of block)" : ""
                    }`
                );
                const parent = reference.parentElement;
                if (this.isBoundaryInsertionNodeMergeable(reference, currentNode)) {
                    this.processThrough("element_to_isolate_processors", currentNode, index === 0);
                    nodes = [...currentNode.childNodes]; // unwrap
                    console.log(`${actionIndex++}) mergeable => unwrap => ${printNodes(nodes)}`);
                    didUnwrap = true;
                } else if (
                    isOnly &&
                    // I wanted to use !isUnremovable but that didn't work!
                    !isEditionBoundary(parent, this.editable) &&
                    isBlock(currentNode) &&
                    isParagraphRelatedElement(parent) &&
                    isEmptyBlock(parent)
                ) {
                    // Will have to be removed later.
                    parent.before(this.document.createTextNode(""));
                    const next = parent.previousSibling;
                    console.log(
                        `${actionIndex++}) inserting 1 before an empty block => remove the empty block (${printNode(
                            parent
                        )})`
                    );
                    parent.remove();
                    console.log(`=> ref = ${printNode(next)}`);
                    console.log(`dom: ${printNode(this.editable)}`);
                    reference = next;
                } else if (
                    isLast &&
                    startRef?.childNodes?.length &&
                    startRef.previousSibling &&
                    currentNode.nodeType !== Node.TEXT_NODE
                ) {
                    // todo: use previousLeaf...
                    reference = rightPos(lastLeaf(startRef.previousSibling))[0];
                    if (reference.nodeType !== Node.TEXT_NODE || reference.length) {
                        // Will have to be removed later.
                        reference.after(this.document.createTextNode(""));
                        reference = reference.nextSibling;
                    }
                    console.log(
                        "last element to insert and ref has no children => move ref to previous leaf"
                    );
                    console.log(`=> ref = ${printNode(reference)}`);
                }
            }
            while (nodes.length) {
                let node = nodes.shift();
                // See if we can insert it there.
                reference = this.adjustReferenceToNode(node, reference, actionIndex);
                if (!this.canInsertNodeBefore(node, reference)) {
                    console.log("still can't insert and options exhausted => inline node");
                    // Inline the content to insert.
                    // There will be more nodes to insert after this.
                    makeContentsInline(node);
                    if (isBlock(node)) {
                        if (this.dependencies.split.isSplittable(node)) {
                            nodes.unshift(...node.childNodes);
                            didUnwrap = true;
                            console.log(`=> inlining => nodes = ${printNodes(nodes)}`);
                        } else {
                            console.log(`can't inline => nodes = ${printNodes(nodes)}`);
                        }
                    }
                    node = nodes.shift();
                }
                if (didUnwrap && didUnwrapPrevious) {
                    console.log(`${actionIndex++}) previous unwrapped too`);
                    // We're inserting two elements that we need to unwrap, but
                    // we want to preserve the newline between them, so we split.
                    // We need to keep the empty text node as it holds our reference.
                    const params = {
                        targetNode: reference,
                        targetOffset: 0,
                    };
                    if (this.dependencies.split.isSplittable(closestBlock(reference))) {
                        if (!reference.nextSibling) {
                            // Will have to be removed later.
                            reference.after(this.document.createTextNode(""));
                        }
                        const next = reference.nextSibling;
                        this.dependencies.split.splitBlockNode(params);
                        console.log(`=> split => dom: ${printNode(this.editable)}`);
                        if (!reference.isConnected) {
                            reference = next;
                        } else {
                            next.remove();
                        }
                        console.log(`=> ref = ${printNode(reference)}`);
                        // The reference shouldn't have changed, it just moved
                        // into a new parent.
                        // What to do with the potential empty block at the end?
                    } else {
                        nodes.unshift(node);
                        node = this.document.createElement("br");
                        console.log(
                            `=> insert br first => nodes = ${printNodes([node, ...nodes])}`
                        );
                        // this.dependencies.lineBreak.insertLineBreakNode(params);
                    }
                }
                if (node) {
                    console.log(`final ref = ${printNode(reference)}`);
                    node = this.processThrough("node_to_insert_processors", node, reference);
                    console.log("node processed:", printNode(node, false));
                    const block = closestBlock(reference);
                    const wasShrunkBlock = reference === block && isShrunkBlock(block);
                    // Maybe instead check if reference is a fakelinebreak and
                    // if so remove it afterwards? Not sure that would be
                    // enough.
                    reference.before(node);
                    console.log(
                        `%c${actionIndex++}) ref.before(${printNode(node)}) => dom: ${printNode(
                            this.editable
                        )}`,
                        "color: lightgreen"
                    );
                    const cleanedTrailingBr = cleanTrailingBR(reference.parentElement);
                    if (cleanedTrailingBr === reference) {
                        if (!node.nextSibling) {
                            // Will have to be removed later.
                            node.after(this.document.createTextNode(""));
                        }
                        reference = node.nextSibling;
                        console.log(
                            `reference was unnecessary BR => removed => dom: ${printNode(
                                this.editable
                            )}`
                        );
                        console.log(`=> ref = ${printNode(reference)}`);
                    } else if (
                        wasShrunkBlock ||
                        (!index &&
                            isBlock(node) &&
                            isParagraphRelatedElement(reference) &&
                            isEmptyBlock(reference))
                    ) {
                        if (!reference.nextSibling) {
                            // Will have to be removed later.
                            reference.after(this.document.createTextNode(""));
                        }
                        const next = reference.nextSibling;
                        reference.remove();
                        reference = next;
                        if (wasShrunkBlock) {
                            console.log(
                                `reference was shrunk block => removed => dom: ${printNode(
                                    this.editable
                                )}`
                            );
                        } else {
                            // Replace the old empty block with the new one.
                            // TODO: centralize the two places where we do that!
                            console.log(
                                `started with inserting block before empty block => the new one replaces the old one => dom: ${printNode(
                                    this.editable
                                )}`
                            );
                        }
                        console.log(`=> ref = ${printNode(reference)}`);
                    }
                    insertedContent.push(node);
                }
                didUnwrapPrevious = false;
            }
            didUnwrapPrevious = didUnwrap;
        }
        console.log("DONE INSERTING");
        // We created an empty text node as reference -> remove it.
        if (reference.nodeType === Node.TEXT_NODE && reference.textContent === "") {
            console.log("reference is empty text node => remove");
            reference.remove();
        }
        // TODO: properly remove any created empty element by reference.
        if (isShrunkBlock(reference)) {
            // We replace the block with the new one.
            console.log(`reference is shrunk block => remove`);
            reference.remove();
        } else if (
            reference.nodeType === Node.ELEMENT_NODE &&
            !isSelfClosingElement(reference) &&
            !reference.childElementCount &&
            !reference.textContent
        ) {
            console.log("reference is empty non-self-closing element => remove");
            reference.remove();
        }
        console.log(`inserted:\n${printNodes(insertedContent, true)}`);
        return insertedContent;
    }

    adjustReferenceToNode(node, reference, actionIndex) {
        const parent = reference.parentElement;
        if (this.canInsertNodeBefore(node, reference) || isEditionBoundary(parent, this.editable)) {
            return reference;
        }
        console.log(
            `%c${actionIndex++}) can't insert ${printNode(node)} in ${printNode(
                reference.parentElement
            )}`,
            "color: lightred"
        );
        if (this.isAtStartOfBlock(reference)) {
            console.log(`=> ref = ${printNode(parent)}`);
            return this.adjustReferenceToNode(node, parent, actionIndex);
        }
        if (nodeSize(reference) === 0 && this.isAtEndOfBlock(reference)) {
            // Will have to be removed later.
            parent.after(this.document.createTextNode(""));
            console.log("no next => create empty text node");
            console.log(`=> ref to next = ${printNode(parent.nextSibling)}`);
            return this.adjustReferenceToNode(node, parent.nextSibling, actionIndex);
        }
        if (this.dependencies.split.isSplittable(parent)) {
            // Will this work or do I have to look for the
            // nearest block?
            this.dependencies.split.splitElement(parent, childNodeIndex(reference));
            console.log(`=> split => dom: ${printNode(this.editable)}`);
            // The reference shouldn't have changed, it just moved
            // into a new parent.
            // What to do with the potential empty block at the end?
            return this.adjustReferenceToNode(
                node,
                isBlock(reference.parentElement) ? reference : reference.parentElement,
                actionIndex
            );
        }
        return reference;
    }

    oldIsAtStartOfBlock(node) {
        const block = closestBlock(node);
        return firstLeaf(block) === node;
    }
    isAtStartOfBlock(node) {
        const parentBlock = closestBlock(node);
        while (node !== parentBlock) {
            if (childNodeIndex(node) !== 0) {
                return false;
            }
            node = node.parentElement;
        }
        return true;
    }

    isAtEndOfBlock(node) {
        const parentBlock = closestBlock(node);
        while (node !== parentBlock) {
            if (childNodeIndex(node) !== nodeSize(node.parentElement) - 1) {
                return false;
            }
            node = node.parentElement;
        }
        return true;
    }
    isBoundaryInsertionNodeMergeable(reference, node) {
        if (!isBlock(node) || isEmptyBlock(node) || this.dependencies.split.isUnsplittable(node)) {
            return false;
        }
        const referenceBlock = closestBlock(reference);
        if (
            (isParagraphRelatedElement(referenceBlock) && isEmptyBlock(referenceBlock)) ||
            isEditionBoundary(referenceBlock, this.editable)
        ) {
            return false;
        }
        if (
            node.nodeName === referenceBlock.nodeName ||
            (referenceBlock.nodeName === "DIV" &&
                this.dependencies.split.isUnsplittable(referenceBlock))
        ) {
            return true;
        }
        return (
            this.checkPredicates(
                "is_boundary_insertion_block_mergeable_predicates",
                referenceBlock,
                node
            ) ?? false
        );
    }

    oldInsertPreparedContent(nodesToInsert, currentNode, context, insertedContent) {
        while (currentNode) {
            const insertedNodes = [];
            const fragment = this.document.createDocumentFragment();
            fragment.replaceChildren(currentNode);
            while (fragment.hasChildNodes()) {
                if (
                    isBlock(fragment.firstChild) &&
                    !allowsParagraphRelatedElements(context.reference)
                ) {
                    // Split blocks at the edges if inserting new blocks
                    // (preventing <p><p>text</p></p> or
                    // <li><li>text</li></li> scenarios).
                    let didMakeParentCompatible = false;
                    while (
                        !didMakeParentCompatible &&
                        !this.oldIsParentCompatible(context.reference, fragment.firstChild) &&
                        // This forces us to stop at the nearest
                        // `p[contenteditable=true]` and insert in there even if
                        // it's technically not allowed. This is a bit odd and
                        // whitebox but this is because multiple parameters of
                        // the use case are interacting. See test: "stops at
                        // boundary when inserting unfit content".
                        !isEditionBoundary(context.reference.parentElement, this.editable)
                    ) {
                        if (this.dependencies.split.isSplittable(context.reference.parentElement)) {
                            const offset =
                                childNodeIndex(context.reference) + (context.insertBefore ? 0 : 1);
                            if (offset) {
                                // Split the parent.
                                const [left, right] = this.dependencies.split.splitElement(
                                    context.reference.parentElement,
                                    offset
                                );
                                const otherNode = context.insertBefore ? left : right;
                                if (isBlock(otherNode)) {
                                    fillShrunkPhrasingParent(otherNode);
                                }
                                // Empty blocks created by splitting should
                                // be removed when they are no longer
                                // meaningful.
                                if (
                                    right.isConnected &&
                                    (isParagraphRelatedElement(right) ||
                                        isListItemElement(right)) &&
                                    right.parentElement.isContentEditable &&
                                    isEmptyBlock(right)
                                ) {
                                    right.remove();
                                }
                                context.reference = context.insertBefore ? right : left;
                            } else if (isBlock(context.reference)) {
                                fillShrunkPhrasingParent(context.reference);
                                didMakeParentCompatible = true;
                            } else {
                                // Climb past the parent.
                                context.reference = context.reference.parentElement;
                            }
                        } else if (this.dependencies.split.isSplittable(fragment.firstChild)) {
                            // Make the node and its contents inline.
                            makeContentsInline(fragment.firstChild);
                            if (isBlock(fragment.firstChild)) {
                                unwrapContents(fragment.firstChild);
                            }
                            didMakeParentCompatible = true;
                        } else {
                            // Climb past the parent.
                            context.reference = context.reference.parentElement;
                        }
                        if (
                            didMakeParentCompatible &&
                            !this.oldIsParentCompatible(context.reference, fragment.firstChild)
                        ) {
                            // TODO AGE: If we never get this,
                            // `didMakeParentCompatible` can go. If we do,
                            // find out how come we want to insert in a
                            // non-compatible node.
                            console.warn(
                                "I would have expected the parent to have been made compatible."
                            );
                        }
                    }
                    const nodeToInsert = this.processThrough(
                        "node_to_insert_processors",
                        fragment.firstChild,
                        context.reference
                    );
                    this.trigger("on_will_insert_node_handlers", nodeToInsert, context.reference);
                    // Now insert.
                    if (context.insertBefore) {
                        context.reference.before(nodeToInsert);
                        context.insertBefore = false;
                    } else {
                        context.reference.after(nodeToInsert);
                    }
                    if (context.reference.tagName !== "BR" && isShrunkBlock(context.reference)) {
                        context.reference.remove();
                    }
                    insertedNodes.push(nodeToInsert);
                }
                insertedContent.push(...insertedNodes);
                context.reference = insertedNodes.at(-1);
                // Now we've inserted content, remove the empty text node created earlier.
                context.textNode?.remove();
                // Prepare the next insertion.
                currentNode = nodesToInsert.shift();
                if (currentNode && !isBlock(currentNode)) {
                    // We need to prepare the insertion context again to move to the
                    // next leaf and make sure our reference is a text node.
                    const position = getDeepestEditablePosition(...rightPos(context.reference));
                    context = this.prepareInsertionContext(position);
                }
            }
        }
        return insertedContent;
    }

    /**
     * Get a reference node before which to insert the content.
     *
     * @param {Node} [reference]
     * @returns {Node}
     */
    getInsertionReference(reference) {
        let position;
        if (reference) {
            position = [reference, 0];
        } else {
            const selection = this.dependencies.selection.getEditableSelection();
            position = [selection.anchorNode, selection.anchorOffset];
        }
        // Can't use `getDeepestPosition` or `getDeepestEditablePosition`
        // because they skip non-tangible nodes and here we want to be able to
        // target an empty text node since it's just a reference for insertion.
        let [node, offset] = position;
        if (node.childNodes.length) {
            if (offset === node.childNodes.length) {
                // Target after the last child.
                // Will have to be removed later.
                node.append(this.document.createTextNode(""));
                node = node.lastChild;
                offset = 0;
            } else {
                node = node.childNodes[offset];
                offset = 0;
            }
        }
        // Will be empty text node if split at end -> remove it later.
        if (node.nodeType === Node.TEXT_NODE) {
            if (offset === 0) {
                console.log("(ref back)");
            } else {
                console.log("(ref = split text)");
            }
            return offset === 0 ? node : node.splitText(offset);
        } else if (!reference && !isEditionBoundary(node, this.editable)) {
            // Only go deeper once we're working off a previously computed
            // reference. The first time, just find the actual location where we
            // want to start inserting.
            console.log("(ref down one => stop there for the first time)");
            return node;
        } else if (node.childNodes.length) {
            console.log("(ref go deeper)");
            return this.getInsertionReference(node);
        } else if (isSelfClosingElement(node)) {
            console.log("(ref back)");
            return node;
        } else {
            console.log("(ref = empty text node before element)");
            // Will have to be removed later.
            node.prepend(this.document.createTextNode(""));
            return node.firstChild;
        }
    }

    /**
     * ADAPT CONTEXT FOR INSERTION.
     *
     * Make sure the place where we insert is ready for the insertion.
     *
     * @param {[Node, number]} [position]
     * @returns {{reference: Node, textNode?: Node, insertBefore: boolean}}
     */
    prepareInsertionContext(position) {
        if (!position) {
            const selection = this.dependencies.selection.getEditableSelection();
            position = [selection.anchorNode, selection.anchorOffset];
        }
        const [node, offset] = position;
        let textNode, reference;
        let insertBefore = false;
        if (node.nodeType === Node.TEXT_NODE) {
            insertBefore = !offset;
            if (offset !== 0 && offset !== node.length) {
                node.splitText(offset);
            }
            reference = node;
        } else if (offset === 0) {
            textNode = this.document.createTextNode("");
            if (isSelfClosingElement(node)) {
                node.parentNode.insertBefore(textNode, node);
            } else {
                node.prepend(textNode);
            }
            reference = textNode;
        } else {
            reference = childNodes(node).at(offset - 1);
        }
        return { reference, textNode, insertBefore };
    }

    /**
     * Decide whether an inserted block wrapper can be removed and its contents
     * merged into the current block. This preserves natural editing behavior
     * such as pasting a paragraph into the middle of another paragraph without
     * creating nested/duplicated paragraph wrappers.
     *
     * @param {Node} node
     * @returns { boolean }
     */
    shouldUnwrap(node) {
        const selection = this.dependencies.selection.getEditableSelection();
        const block = closestBlock(selection.anchorNode);
        return (
            (isParagraphRelatedElement(node) || isListItemElement(node)) &&
            !isEmptyBlock(block) &&
            !isEmptyBlock(node) &&
            isContentEditable(block) &&
            (isContentEditable(node) ||
                (!node.isConnected && !closestElement(node, "[contenteditable]"))) &&
            !this.dependencies.split.isUnsplittable(node) &&
            (node.nodeName === block.nodeName ||
                (this.dependencies.baseContainer.isCandidateForBaseContainer(node) &&
                    this.dependencies.baseContainer.isCandidateForBaseContainer(block)) ||
                block.nodeName === "PRE" ||
                (block.nodeName === "DIV" && this.dependencies.split.isUnsplittable(block))) &&
            // If the selection anchorNode is the editable itself, the content
            // should not be unwrapped.
            !isEditionBoundary(selection.anchorNode, this.editable)
        );
    }

    /**
     * Decide whether an inserted block wrapper can be removed and its contents
     * merged into the current block. This preserves natural editing behavior
     * such as pasting a paragraph into the middle of another paragraph without
     * creating nested/duplicated paragraph wrappers.
     *
     * @param {Node} node
     * @returns { boolean }
     */
    loggedShouldUnwrap(node) {
        const selection = this.dependencies.selection.getEditableSelection();
        const block = closestBlock(selection.anchorNode);
        if (isParagraphRelatedElement(node)) {
            console.log("node is paragraph related");
        } else if (isListItemElement(node)) {
            console.log("node is list item");
        } else {
            console.log("node is not paragraph related or list item => should not unwrap");
            return false;
        }
        if (isEmptyBlock(block)) {
            console.log("block is empty => should not unwrap");
            return false;
        } else {
            console.log("block is not empty");
        }
        if (isEmptyBlock(node)) {
            console.log("node is empty block => should not unwrap");
            return false;
        } else {
            console.log("node is not empty block");
        }
        if (isContentEditable(block)) {
            console.log("block is contenteditable");
        } else {
            console.log("block is not contenteditable => should not unwrap");
            return false;
        }
        if (isContentEditable(node)) {
            console.log("node is contenteditable");
        } else if (!node.isConnected) {
            console.log("node is contenteditable");
            console.log("node is not connected");
            if (!closestElement(node, "[contenteditable]")) {
                console.log("node has no closest contenteditable element");
            } else {
                console.log("node has closest contenteditable element => should not unwrap");
                return false;
            }
        } else {
            console.log("node is not contenteditable");
            console.log("node is connected => should not unwrap");
            return false;
        }
        if (this.dependencies.split.isUnsplittable(node)) {
            console.log("node is unsplittable => should not unwrap");
            return false;
        } else {
            console.log("node is splittable");
        }
        if (node.nodeName === block.nodeName) {
            console.log("node is same type as block");
        } else {
            const isCandidate = this.dependencies.baseContainer.isCandidateForBaseContainer(node);
            const isBlockCandidate =
                this.dependencies.baseContainer.isCandidateForBaseContainer(block);
            console.log("node is not same type as block");
            if (isCandidate) {
                console.log("node is candidate for base container");
                if (isBlockCandidate) {
                    console.log("block is candidate for base container");
                } else {
                    console.log("block is not candidate for base container");
                }
            } else {
                console.log("node is not candidate for base container");
            }
            if (!isCandidate || !isBlockCandidate) {
                if (block.nodeName === "PRE") {
                    console.log("block is pre");
                } else {
                    console.log("block is not pre");
                    if (block.nodeName === "DIV") {
                        console.log("block is div");
                        if (this.dependencies.split.isUnsplittable(block)) {
                            console.log("block is unsplittable");
                        } else {
                            console.log("block is splittable => should not unwrap");
                            return false;
                        }
                    } else {
                        console.log("block is not div => should not unwrap");
                        return false;
                    }
                }
            }
            if (isEditionBoundary(selection.anchorNode, this.editable)) {
                console.log("is edition boundary => should not unwrap");
                // If the selection anchorNode is the editable itself, the content
                // should not be unwrapped.
                return false;
            } else {
                console.log("is not edition boundary");
            }
        }
        console.log("=> should unwrap");
        return true;
    }

    canInsertNodeBefore(node, reference) {
        if (!isBlock(node)) {
            return true;
        }
        const parent = reference.parentElement;
        return (
            isBlock(parent) &&
            allowsParagraphRelatedElements(parent) &&
            (this.checkPredicates("is_parent_compatible_for_insertion_predicates", parent, node) ??
                true)
        );
    }

    oldIsParentCompatible(reference, nodeToInsert) {
        return (
            isEditionBoundary(reference, this.editable) ||
            (allowsParagraphRelatedElements(reference.parentElement) &&
                !(
                    isListItemElement(reference.parentElement) &&
                    !this.dependencies.split.isUnsplittable(nodeToInsert)
                ))
        );
    }

    /**
     * @param {HTMLElement} source
     * @param {HTMLElement} target
     */
    copyAttributes(source, target) {
        if (source?.nodeType !== Node.ELEMENT_NODE || target?.nodeType !== Node.ELEMENT_NODE) {
            return;
        }
        const ignoredAttrs = new Set(this.getResource("system_attributes"));
        const ignoredClasses = new Set(this.getResource("system_classes"));
        for (const attr of source.attributes) {
            if (ignoredAttrs.has(attr.name)) {
                continue;
            }
            if (attr.name !== "class" || ignoredClasses.size === 0) {
                target.setAttribute(attr.name, attr.value);
            } else {
                const classes = [...source.classList];
                for (const className of classes) {
                    if (!ignoredClasses.has(className)) {
                        target.classList.add(className);
                    }
                }
            }
        }
    }

    /**
     * Basic method to change an element tagName.
     * It is a technical function which only modifies a tag and its attributes.
     * It does not modify descendants nor handle the cursor.
     * @see setBlock for the more thorough command.
     *
     * @param {HTMLElement} el
     * @param {string} newTagName
     */
    setTagName(el, newTagName) {
        const document = el.ownerDocument;
        if (el.tagName === newTagName) {
            return el;
        }
        const newEl = document.createElement(newTagName);
        const content = childNodes(el);
        if (isListItemElement(el)) {
            el.append(newEl);
            newEl.replaceChildren(...content);
        } else {
            if (el.parentElement) {
                el.before(newEl);
            }
            this.copyAttributes(el, newEl);
            newEl.replaceChildren(...content);
            el.remove();
        }
        return newEl;
    }

    /**
     * Remove system-specific classes, attributes, and style properties from a
     * fragment or an element.
     *
     * @param {DocumentFragment|HTMLElement} root
     */
    removeSystemProperties(root) {
        const clean = (element) => {
            removeClass(element, ...this.systemClasses);
            this.systemAttributes.forEach((attr) => element.removeAttribute(attr));
            removeStyle(element, ...this.systemStyleProperties);
        };
        if (root.matches?.(this.systemPropertiesSelector)) {
            clean(root);
        }
        for (const element of root.querySelectorAll(this.systemPropertiesSelector)) {
            clean(element);
        }
    }

    /**
     * Determines if a block element can be safely retagged.
     *
     * Certain blocks (like 'o_savable') should not be retagged because doing so
     * will recreate the block, potentially causing issues. This function checks
     * if retagging a block is safe.
     *
     * @param {HTMLElement} block
     * @returns {boolean}
     */
    isRetaggingSafe(block) {
        return !(
            (isParagraphRelatedElement(block) ||
                isListItemElement(block) ||
                isPhrasingContent(block)) &&
            this.dependencies.delete.isUnremovable(block)
        );
    }

    getBlocksToSet() {
        const isCollapsed = this.dependencies.selection.getEditableSelection().isCollapsed;
        const targetedNodes = this.dependencies.selection.getTargetedNodes();
        const lastTargetedNode = targetedNodes.slice(-1)[0];
        const targetedBlocks = [...new Set(targetedNodes.map(closestBlock).filter(Boolean))];
        return targetedBlocks.filter(
            (block) =>
                // If the selection ends in a block, the block is not visibly
                // selected so exclude it.
                (isCollapsed || block !== lastTargetedNode) &&
                this.isRetaggingSafe(block) &&
                !descendants(block).some((descendant) => targetedBlocks.includes(descendant)) &&
                block.isContentEditable
        );
    }

    canSetBlock() {
        return this.getBlocksToSet().length > 0;
    }

    /**
     * @param {Object} param0
     * @param {string} param0.tagName
     * @param {string} [param0.extraClass]
     */
    setBlock({ tagName, extraClass = "" }) {
        const createNewCandidate = () => {
            let newCandidate = this.document.createElement(tagName.toUpperCase());
            if (extraClass) {
                newCandidate.classList.add(extraClass);
            }
            if (this.dependencies.baseContainer.isCandidateForBaseContainer(newCandidate)) {
                const baseContainer = this.dependencies.baseContainer.createBaseContainer({
                    nodeName: newCandidate.nodeName,
                });
                this.copyAttributes(newCandidate, baseContainer);
                newCandidate = baseContainer;
            }
            return newCandidate;
        };
        let newCandidate = createNewCandidate();
        this.dependencies.split.splitBlockSegments();
        const cursors = this.dependencies.selection.preserveSelection();
        const newEls = [];
        for (const block of this.getBlocksToSet()) {
            if (
                isParagraphRelatedElement(block) ||
                isListItemElement(block) ||
                isPhrasingContent(block) ||
                block.nodeName === "BLOCKQUOTE"
            ) {
                if (newCandidate.matches(baseContainerGlobalSelector) && isListItemElement(block)) {
                    continue;
                }
                this.trigger("on_will_set_tag_handlers", block, tagName, cursors);
                const newEl = this.setTagName(block, tagName);
                cursors.remapNode(block, newEl);
                // We want to be able to edit the case `<h2 class="h3">`
                // but in that case, we want to display "Header 2" and
                // not "Header 3" as it is more important to display
                // the semantic tag being used (especially for h1 ones).
                // This is why those are not in `TEXT_STYLE_CLASSES`.
                const headingClasses = ["h1", "h2", "h3", "h4", "h5", "h6"];
                removeClass(newEl, ...FONT_SIZE_CLASSES, ...TEXT_STYLE_CLASSES, ...headingClasses);
                delete newEl.style.fontSize;
                if (extraClass) {
                    newEl.classList.add(extraClass);
                }
                newEls.push(newEl);
            } else {
                // eg do not change a <div> into a h1: insert the h1
                // into it instead.
                newCandidate.replaceChildren(...childNodes(block));
                block.append(newCandidate);
                cursors.remapNode(block, newCandidate);
                newCandidate = createNewCandidate();
            }
        }
        cursors.restore();
        this.dependencies.history.commit();
    }

    removeEmptyClassAndStyleAttributes(root) {
        for (const node of [root, ...descendants(root)]) {
            if (node.classList && !node.classList.length) {
                node.removeAttribute("class");
            }
            if (node.style && !node.style.length) {
                node.removeAttribute("style");
            }
        }
    }
}
