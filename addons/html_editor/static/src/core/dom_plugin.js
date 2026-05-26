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
    isProtecting,
    isProtected,
    isSelfClosingElement,
    isShrunkBlock,
    isUnprotecting,
    isEditorTab,
    isPhrasingContent,
    isVisible,
    getDeepestEditablePosition,
    isEditionBoundary,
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
 * @typedef {((nodeToInsert: Node, reference: HTMLElement) => void)[]} on_will_insert_node_handlers
 *
 * @typedef {((fragment: DocumentFragment) => DocumentFragment)[]} fragment_to_insert_processors
 * @typedef {((nodeToInsert: Node, reference: HTMLElement) => Node)[]} node_to_insert_processors
 *
 * @typedef {((el: HTMLElement) => boolean)[]} are_inlines_allowed_at_root_predicates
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

        const { nodesToInsert, elementsToIsolate } = this.prepareContentForInsertion(content);
        if (!nodesToInsert.length) {
            return nodesToInsert;
        }

        this.trigger("on_will_insert_handlers", nodesToInsert);

        // 2. INSERT THE CONTENT.
        // ======================

        let insertedContent = [];
        let context = this.prepareInsertionContext();

        // All the content needs to be isolated.
        if (nodesToInsert.every((node) => elementsToIsolate.includes(node))) {
            for (const currentNode of nodesToInsert) {
                // TODO AGE: de-duplicate this part.
                // A. ISOLATE AND INSERT BOUNDARY CONTENT.
                // ---------------------------------------
                const children = childNodes(currentNode);
                if (children.length) {
                    for (const child of context.insertBefore
                        ? [...children].reverse()
                        : [...children]) {
                        context.reference[context.insertBefore ? "before" : "after"](child);
                        context.reference = child;
                    }
                    insertedContent.push(...children);
                    context.insertBefore = false;
                }
            }
            // If all the HTML has been isolated, we force a split of the parent
            // element to have the needed new line in the final result
            const nextSibling = context.reference.nextSibling;
            if (this.dependencies.split.isUnsplittable(closestBlock(nextSibling))) {
                const [targetNode, targetOffset] = [nextSibling, 0];
                this.dependencies.lineBreak.insertLineBreakNode({ targetNode, targetOffset });
            } else {
                // If we arrive here, the o_enter index should always be 0.
                const targetNode = nextSibling.parentElement;
                const targetOffset = childNodes(targetNode).indexOf(nextSibling);
                this.dependencies.split.splitBlockNode({ targetNode, targetOffset });
            }
        } else {
            let currentNode = nodesToInsert.shift();
            while (currentNode) {
                const shouldIsolate = elementsToIsolate.includes(currentNode);
                const insertedNodes = [];
                if (shouldIsolate) {
                    // A. ISOLATE AND INSERT BOUNDARY CONTENT.
                    // ---------------------------------------
                    const children = childNodes(currentNode);
                    if (children.length) {
                        for (const child of context.insertBefore
                            ? [...children].reverse()
                            : [...children]) {
                            context.reference[context.insertBefore ? "before" : "after"](child);
                            context.reference = child;
                        }
                        insertedNodes.push(...children);
                        context.insertBefore = false;
                    }
                } else {
                    // B. INSERT THE MIDDLE NODES.
                    // ---------------------------
                    const fragment = this.document.createDocumentFragment();
                    fragment.replaceChildren(currentNode);
                    while (fragment.hasChildNodes()) {
                        if (
                            isBlock(fragment.firstChild) &&
                            !allowsParagraphRelatedElements(context.reference)
                        ) {
                            // Split blocks at the edges if inserting new blocks (preventing
                            // <p><p>text</p></p> or <li><li>text</li></li> scenarios).
                            let nextRef = context.reference;
                            while (
                                nextRef &&
                                !this.isParentCompatible(nextRef, fragment.firstChild)
                            ) {
                                context.reference = nextRef;
                                nextRef = undefined;
                                if (
                                    this.dependencies.split.isSplittable(
                                        context.reference.parentElement
                                    )
                                ) {
                                    const offset =
                                        childNodeIndex(context.reference) +
                                        (context.insertBefore ? 0 : 1);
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
                                        // Empty blocks created by splitting should be removed when they are no
                                        // longer meaningful.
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
                                    } else {
                                        // Climb past the parent.
                                        context.reference = context.reference.parentElement;
                                    }
                                } else if (
                                    this.dependencies.split.isSplittable(fragment.firstChild)
                                ) {
                                    // Make the node and its contents inline.
                                    makeContentsInline(fragment.firstChild);
                                    if (isBlock(fragment.firstChild)) {
                                        unwrapContents(fragment.firstChild);
                                    }
                                } else if (
                                    !isEditionBoundary(
                                        context.reference.parentElement,
                                        this.editable
                                    )
                                ) {
                                    // Climb past the parent.
                                    context.reference = context.reference.parentElement;
                                }
                            }
                        }
                        const nodeToInsert = this.processThrough(
                            "node_to_insert_processors",
                            fragment.firstChild,
                            context.reference
                        );
                        this.trigger(
                            "on_will_insert_node_handlers",
                            nodeToInsert,
                            context.reference
                        );
                        // Now insert.
                        if (context.insertBefore) {
                            context.reference.before(nodeToInsert);
                            context.insertBefore = false;
                        } else {
                            context.reference.after(nodeToInsert);
                        }
                        if (
                            context.reference.tagName !== "BR" &&
                            isShrunkBlock(context.reference)
                        ) {
                            context.reference.remove();
                        }
                        insertedNodes.push(nodeToInsert);
                    }
                }
                insertedContent.push(...insertedNodes);
                context.reference = insertedNodes.at(-1);
                // Now we've inserted content, remove the empty text node created earlier.
                context.textNode?.remove();
                // Prepare the next insertion.
                const next = nodesToInsert.shift();
                if (elementsToIsolate.includes(next)) {
                    // We need to prepare the insertion context again to move to
                    // the next leaf and make sure our reference is a text node.
                    const position = getDeepestEditablePosition(...rightPos(context.reference));
                    context = this.prepareInsertionContext(position);
                }
                currentNode = next;
            }
        }

        // 3. CLEAN UP THE RESULTING DOM.
        // ==============================

        this.trigger("on_inserted_handlers", insertedContent);

        // TODO AGE: see if we can do without adding these BR of remove them as
        // soon as they're not useful anymore.
        for (const parent of getConnectedParents(insertedContent)) {
            if (
                !isProtecting(parent) &&
                !(isProtected(parent) && !isUnprotecting(parent)) &&
                parent.isContentEditable
            ) {
                cleanTrailingBR(parent);
            }
        }

        // 4. RESTORE THE CURSOR.
        // ======================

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
                // Correct the position if it happens to be in the editable root.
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
     * list of nodes to insert and a list of elements to isolate.
     *
     * @param {string | DocumentFragment | Element | null} content
     * @returns {{ nodesToInsert: Node[], elementsToIsolate: Element[]}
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

        const elementsToIsolate = [];
        // In case the html inserted is all contained in a single root <p> or
        // <li> tag, we take the all content of the <p> or <li> and avoid
        // inserting the <p> or <li>.
        if (
            fragment.childElementCount === 1 &&
            (this.dependencies.baseContainer.isCandidateForBaseContainer(fragment.firstChild) ||
                this.shouldUnwrap(fragment.firstChild))
        ) {
            fragment.replaceChildren(...childNodes(fragment.firstElementChild));
        } else if (fragment.childElementCount > 1) {
            // Grab the content of the first/last child blocks and isolate it.
            for (const boundary of ["first", "last"]) {
                const selection = this.dependencies.selection.getEditableSelection();
                const block = closestBlock(selection.anchorNode);
                const isAtBlockBoundary =
                    boundary === "first"
                        ? firstLeaf(block) === selection.anchorNode && selection.anchorOffset === 0
                        : lastLeaf(block) === selection.focusNode &&
                          selection.focusOffset === nodeSize(selection.focusNode);
                const element = fragment[`${boundary}ElementChild`];
                if (!isAtBlockBoundary && this.shouldUnwrap(element)) {
                    // TODO AGE: see if this should just be unwrapped here so we
                    // can insert like any other node.
                    elementsToIsolate.push(element);
                    // Unwrap the deepest nested first <li> element in the
                    // container to extract and paste the text content of the
                    // list.
                    if (isListItemElement(element)) {
                        const deepestBlock = closestBlock(
                            boundary === "first" ? firstLeaf(element) : lastLeaf(element)
                        );
                        this.dependencies.split.splitAroundUntil(deepestBlock, element);
                        element.replaceChildren(...childNodes(deepestBlock));
                    }
                }
            }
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

        return { nodesToInsert: childNodes(fragment), elementsToIsolate };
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

    isParentCompatible(reference, nodeToInsert) {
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
