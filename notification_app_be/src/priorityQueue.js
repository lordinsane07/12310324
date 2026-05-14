// bounded min-heap for top N items by score
class MinHeap {
  constructor(max) {
    this.heap = [];
    this.max = max;
  }

  _parent(i) { return (i - 1) >> 1; }
  _left(i) { return 2 * i + 1; }
  _right(i) { return 2 * i + 2; }
  _swap(a, b) { [this.heap[a], this.heap[b]] = [this.heap[b], this.heap[a]]; }

  _up(i) {
    while (i > 0 && this.heap[this._parent(i)].score > this.heap[i].score) {
      this._swap(i, this._parent(i));
      i = this._parent(i);
    }
  }

  _down(i) {
    let s = i, l = this._left(i), r = this._right(i);
    if (l < this.heap.length && this.heap[l].score < this.heap[s].score) s = l;
    if (r < this.heap.length && this.heap[r].score < this.heap[s].score) s = r;
    if (s !== i) { this._swap(i, s); this._down(s); }
  }

  push(item) {
    if (this.heap.length < this.max) {
      this.heap.push(item);
      this._up(this.heap.length - 1);
    } else if (item.score > this.heap[0].score) {
      this.heap[0] = item;
      this._down(0);
    }
  }

  sorted() {
    return [...this.heap].sort((a, b) => b.score - a.score);
  }
}

module.exports = { MinHeap };
