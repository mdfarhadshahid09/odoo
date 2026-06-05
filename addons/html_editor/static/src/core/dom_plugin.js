import { Plugin } from "../plugin";
import { closestBlock, isBlock } from "../utils/blocks";
import {
    cleanTrailingBR,
    fillEmpty,
    makeContentsInline,
    removeClass,
    removeStyle,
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

        // Delete any selected content before inserting.
        if (!this.dependencies.selection.getEditableSelection().isCollapsed) {
            this.dependencies.delete.deleteSelection();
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
            fragment.textContent = content;
        } else {
            if (content.nodeType === Node.ELEMENT_NODE) {
                this.processThrough("normalize_processors", content);
            } else {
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
        if (
            fragment.childElementCount === 1 &&
            (this.dependencies.baseContainer.isCandidateForBaseContainer(fragment.firstChild) ||
                this.shouldUnwrap(fragment.firstChild))
        ) {
            fragment.replaceChildren(...childNodes(fragment.firstElementChild));
        }

        // Fill empty edge blocks to insert

        // Empty blocks at the pasted fragment boundaries must contain a BR so
        // the browser can place the cursor inside them after insertion.
        const isInNonEditable = (node) =>
            !!closestElement(node, "[contenteditable]")?.contentEditable === "false";
        for (const leaf of [firstLeaf(fragment), lastLeaf(fragment)]) {
            if (isBlock(leaf) && !isInNonEditable(leaf)) {
                fillEmpty(leaf);
            }
        }

        return childNodes(fragment);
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
        let reference;
        let didUnwrapPrevious = false;
        for (let index = 0; index < numberToInsert; index++) {
            const currentNode = nodesToInsert.shift();
            let nodes = [currentNode];
            const startRef = reference;
            reference = this.getInsertionReference(reference);
            let didUnwrap = false;
            const isOnly = numberToInsert === 1;
            const isLast = index === numberToInsert - 1;
            const isFirst = index === 0;
            if (isOnly || isLast || (isFirst && !this.oldIsAtStartOfBlock(reference))) {
                const parent = reference.parentElement;
                if (this.isBoundaryInsertionNodeMergeable(reference, currentNode)) {
                    this.processThrough("element_to_isolate_processors", currentNode, index === 0);
                    nodes = [...currentNode.childNodes]; // unwrap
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
                    parent.remove();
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
                }
            }
            while (nodes.length) {
                let node = nodes.shift();
                // See if we can insert it there.
                reference = this.adjustReferenceToNode(node, reference);
                if (!this.canInsertNodeBefore(node, reference)) {
                    // Inline the content to insert.
                    // There will be more nodes to insert after this.
                    makeContentsInline(node);
                    if (isBlock(node)) {
                        if (this.dependencies.split.isSplittable(node)) {
                            nodes.unshift(...node.childNodes);
                            didUnwrap = true;
                        }
                    }
                    node = nodes.shift();
                }
                if (didUnwrap && didUnwrapPrevious) {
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
                        if (!reference.isConnected) {
                            reference = next;
                        } else {
                            next.remove();
                        }
                        // The reference shouldn't have changed, it just moved
                        // into a new parent.
                        // What to do with the potential empty block at the end?
                    } else {
                        nodes.unshift(node);
                        node = this.document.createElement("br");
                    }
                }
                if (node) {
                    node = this.processThrough("node_to_insert_processors", node, reference);
                    const block = closestBlock(reference);
                    const wasShrunkBlock = reference === block && isShrunkBlock(block);
                    // Maybe instead check if reference is a fakelinebreak and
                    // if so remove it afterwards? Not sure that would be
                    // enough.
                    reference.before(node);
                    const cleanedTrailingBr = cleanTrailingBR(reference.parentElement);
                    if (cleanedTrailingBr === reference) {
                        if (!node.nextSibling) {
                            // Will have to be removed later.
                            node.after(this.document.createTextNode(""));
                        }
                        reference = node.nextSibling;
                    } else if (
                        wasShrunkBlock ||
                        // Replace the old empty block with the new one.
                        // TODO: centralize the two places where we do that!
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
                    }
                    insertedContent.push(node);
                }
                didUnwrapPrevious = false;
            }
            didUnwrapPrevious = didUnwrap;
        }
        // We created an empty text node as reference -> remove it.
        if (reference.nodeType === Node.TEXT_NODE && reference.textContent === "") {
            reference.remove();
        }
        // TODO: properly remove any created empty element by reference.
        if (isShrunkBlock(reference)) {
            // We replace the block with the new one.
            reference.remove();
        } else if (
            reference.nodeType === Node.ELEMENT_NODE &&
            !isSelfClosingElement(reference) &&
            !reference.childElementCount &&
            !reference.textContent
        ) {
            reference.remove();
        }
        return insertedContent;
    }

    adjustReferenceToNode(node, reference) {
        let parent = reference.parentElement;
        if (this.canInsertNodeBefore(node, reference) || isEditionBoundary(parent, this.editable)) {
            return reference;
        }
        if (this.isAtStartOfBlock(reference)) {
            return this.adjustReferenceToNode(node, parent);
        }
        if (nodeSize(reference) === 0 && this.isAtEndOfBlock(reference)) {
            // Will have to be removed later.
            parent.after(this.document.createTextNode(""));
            return this.adjustReferenceToNode(node, parent.nextSibling);
        }
        if (this.dependencies.split.isSplittable(parent)) {
            this.dependencies.split.splitElement(parent, childNodeIndex(reference));
            // The reference didn't change, it just moved into a new parent.
            parent = reference.parentElement;
            return this.adjustReferenceToNode(node, isBlock(parent) ? reference : parent);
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
            return offset === 0 ? node : node.splitText(offset);
        } else if (!reference && !isEditionBoundary(node, this.editable)) {
            // Only go deeper once we're working off a previously computed
            // reference. The first time, just find the actual location where we
            // want to start inserting.
            return node;
        } else if (node.childNodes.length) {
            return this.getInsertionReference(node);
        } else if (isSelfClosingElement(node)) {
            return node;
        } else {
            // Will have to be removed later.
            node.prepend(this.document.createTextNode(""));
            return node.firstChild;
        }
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
