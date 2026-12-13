# Jinja Syntax

Highlights Jinja templates (`.j2`, `.jinja`, `.jinja2`) and HTML Jinja templates (`.html.j2`, `.htm.j2`, `.xhtml.j2`, `.html.jinja`, `.htm.jinja`, `.xhtml.jinja`, `.html.jinja2`, `.htm.jinja2`, `.xhtml.jinja2`): control blocks, expressions, filters, comments, and `{% raw %}` blocks.

Bare `.j2`, `.jinja`, and `.jinja2` files use the pure `source.jinja` grammar so non-HTML templates (such as configuration or SQL files containing `<`) are highlighted without HTML tag corruption. Compound HTML extensions use `text.html.jinja` together with a bundled MIT-licensed HTML grammar.

The Jinja and Jinja HTML TextMate grammars are adapted from [samuelcolvin/jinjahtml-vscode](https://github.com/samuelcolvin/jinjahtml-vscode) at commit `ac0eede7492eabb7c66d0e1be48491c761be704a` (MIT), and the bundled HTML grammar is adapted from Microsoft's MIT-licensed HTML grammar (with TextMate HTML bundle notice). Both licenses are included.
