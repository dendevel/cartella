% -----------------------------------------------------------------------------
% cartella-classic-cv.cls -- "Cartella Classic" CV
%
% Part of Cartella. Copyright (C) 2026 dendevel.
% SPDX-License-Identifier: AGPL-3.0-or-later
%
% Implements the CV part of the Cartella layout interface, API version 1
% (docs/LAYOUTS.md): a coloured header band, a sidebar column with its own
% background and a main column. The sidebar background continues on every
% page the sidebar reaches; later pages get a small running header.
% -----------------------------------------------------------------------------
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{cartella-classic-cv}[2026/11/15 Cartella Classic layout: CV]

\def\cc@language{ngerman}
\DeclareOption{ngerman}{\def\cc@language{ngerman}}
\DeclareOption{english}{\def\cc@language{english}}
\DeclareOption*{\ClassWarning{cartella-classic-cv}{Unknown option `\CurrentOption'}}
\ProcessOptions\relax

\LoadClass[a4paper]{article}
\RequirePackage{cartella-classic}
\RequirePackage[a4paper, margin=0.8cm]{geometry}
\RequirePackage{paracol}
\RequirePackage{refcount}

\setlist[itemize]{before=\raggedright}
\AtBeginDocument{\cc@textcolouron{cartella-sidebar}{cc-sidebartext}}

% --- Page furniture ------------------------------------------------------------
\newlength{\cc@sidebarwidth}   % background width, set in cvbody
\newlength{\cc@margin}
\setlength{\cc@margin}{0.8cm}

% Last page the sidebar column reaches (from the previous run's label;
% latexmk reruns until it is stable).
\newcommand{\cc@sidebarlastpage}{%
  \ifcsname r@cc-sidebar-end\endcsname\getpagerefnumber{cc-sidebar-end}\else 1\fi}

\AddToHook{shipout/background}{%
  \ifnum\value{page}>\numexpr\cc@sidebarlastpage\relax\else
    \put(0,-\paperheight){\textcolor{cartella-sidebar}{\rule{\cc@sidebarwidth}{\paperheight}}}%
  \fi
  \ifnum\value{page}=1
    \cc@drawheader
  \else
    \put(\cc@margin,-0.5cm){\makebox[0pt][l]{\footnotesize\color{black!55}%
      \cc@firstname\ \textbf{\cc@lastname}\ \textperiodcentered\ \cc@doctitle}}%
    \put(\dimexpr\paperwidth-\cc@margin\relax,-0.5cm){\makebox[0pt][r]{\footnotesize\color{black!55}%
      \cvlabel{page}~\thepage}}%
  \fi
}

% --- Photo -----------------------------------------------------------------------
\def\cc@photo{}
\newcommand{\cvphoto}[1]{\def\cc@photo{#1}}

% Round photo, 4cm across, centred in the sidebar and reaching up into the
% header band. Drawn as an overlay; only \cc@photospace of it takes room in
% the text flow.
\newlength{\cc@photospace}
\setlength{\cc@photospace}{2.38cm}
\newcommand{\cc@photoblock}{%
  \par\nointerlineskip\noindent
  \makebox[\linewidth]{\begin{tikzpicture}[overlay]
    \clip (0,0.2cm) circle (2cm);
    \node at (0,0.2cm) {\includegraphics[width=4cm]{\cc@photo}};
  \end{tikzpicture}}\par
  \nointerlineskip\vspace{\cc@photospace}%
}

% --- Body ------------------------------------------------------------------------
\newenvironment{cvbody}{%
  \small
  \vspace*{\dimexpr\cc@headerheight-\cc@margin-0.55cm\relax}%
  \setlength{\columnsep}{1.5cm}%
  % Sidebar background: left margin + sidebar column + half the gap.
  % Global: page 1 of a one-page CV is shipped out after this group ends.
  \global\cc@sidebarwidth=\dimexpr0.31\textwidth-0.31\columnsep+\cc@margin+0.5\columnsep\relax
  \columnratio{0.31}[0.67]%
  \begin{paracol}{2}%
  \hbadness=5000
  \color{cc-sidebartext}%
  \ifx\cc@photo\@empty\else\cc@photoblock\fi
}{%
  \end{paracol}%
}

\newcommand{\cvswitchcolumn}{%
  \par\label{cc-sidebar-end}%
  \switchcolumn
  \color{black}%
}

% --- Sections --------------------------------------------------------------------
\newcommand{\cvsection}[1]{%
  \par\addvspace{12pt}%
  {\Large\scshape\raggedright #1\par}%
  \nobreak\nointerlineskip\vspace{2.5pt}%
  \noindent\textcolor{cartella-accent}{\rule{\linewidth}{0.4pt}}\par
  \nobreak\vspace{3.5pt}%
}

\newcommand{\cvgroup}[1]{%
  \par\vspace{0.7em}%
  {\footnotesize\scshape\bfseries #1\par}%
  \nobreak\vspace{0.25em}%
}

% --- Rows: date column + content, one small table per row ---------------------------
% A table cannot break across pages, so every row is its own table. The rows
% are collected first, so the date column can take the width of the widest
% date in the block and all rows line up.
\newtoks\cc@rows
\newlength{\cc@datewidth}
\newlength{\cc@tmpwidth}
\def\cc@nextpenalty{0}

\newcommand{\cc@resetrows}{%
  \cc@rows={}%
  \setlength{\cc@datewidth}{0pt}%
  \def\cc@nextpenalty{x}%
}
% \cc@addrow{<date>}{<content>}{<penalty after this row>}
\newcommand{\cc@addrow}[3]{%
  \settowidth{\cc@tmpwidth}{#1}%
  \ifdim\cc@tmpwidth>\cc@datewidth\setlength{\cc@datewidth}{\cc@tmpwidth}\fi
  \if x\cc@nextpenalty
    \cc@rows=\expandafter{\the\cc@rows\cc@row{#1}{#2}}%
  \else
    \edef\cc@sep{\noexpand\par\noexpand\penalty\cc@nextpenalty\relax\noexpand\nointerlineskip}%
    \cc@rows=\expandafter\expandafter\expandafter{\expandafter\the\expandafter\cc@rows\cc@sep\cc@row{#1}{#2}}%
  \fi
  \def\cc@nextpenalty{#3}%
}
\newcommand{\cc@row}[2]{\expandafter\cc@rowwithspec\expandafter{\cc@rowspec}{#1}{#2}}
\newcommand{\cc@rowwithspec}[3]{%
  \noindent\begin{tabularx}{\linewidth}{#1}#2 & #3 \\\end{tabularx}%
}
\newcommand{\cc@flushrows}{%
  \begingroup\setlength{\parskip}{0pt}%
  \the\cc@rows\par
  \endgroup
}

% Experience and education: dates | content, with a vertical rule.
\newenvironment{cvtimeline}{%
  \cc@resetrows
  \def\cc@rowspec{>{\raggedleft\arraybackslash}p{\cc@datewidth}|X}%
}{%
  \cc@flushrows
}

\newcommand{\cvemployer}[2]{\cc@addrow{#1}{\textbf{#2}}{10000}}

\newcommand{\cvposition}[4]{%
  \cc@addrow{#1}{%
    \textsc{#2}\cc@ifempty{#3}{}{$\,\cdot\,$#3}%
    \cc@ifempty{#4}{}{\cc@details{%
      \begin{itemize}[nosep, topsep=0pt, partopsep=0pt, leftmargin=*]#4\end{itemize}%
      \par\kern0.7em}}%
  }{0}%
}

\newcommand{\cvdegree}[6]{%
  \cc@addrow{#1}{%
    \textbf{#2}\newline\textsc{#3}\cc@ifempty{#4}{}{ $\,\cdot\,$ #4}%
    \cc@ifempty{#5}{}{\newline #5}%
    \cc@ifempty{#6}{}{\newline{\color{black!70}\footnotesize\cvlabel{thesis}: \textit{#6}}}%
  }{0}%
}

% Grey, small detail text under a row, as a top-aligned box so its full
% height counts towards the row.
\newcommand{\cc@details}[1]{%
  \newline{\color{black!70}\footnotesize
    \begin{minipage}[t]{\linewidth}#1\end{minipage}}%
}

% Certificates and other dated entries: dates | text, no rule.
\newenvironment{cvdatedlist}{%
  \cc@resetrows
  \def\cc@rowspec{@{}>{\raggedleft\arraybackslash}p{\cc@datewidth}>{\raggedright\arraybackslash}X@{}}%
}{%
  \cc@flushrows
}
\newcommand{\cvdated}[3]{\cc@addrow{#1}{#2\cc@ifempty{#3}{}{ \textemdash{} #3}}{0}}

% --- Personal data ---------------------------------------------------------------
\newif\ifcc@hadrows
\newif\ifcc@hadcontact
\newenvironment{cvpersonal}{%
  \cc@rows={}\cc@hadrowsfalse\cc@hadcontactfalse
}{%
  \begingroup
  \setlength{\tabcolsep}{3pt}%
  \begin{tabularx}{\linewidth}{>{\small\bfseries}l >{\small\raggedright\arraybackslash}X}
    \the\cc@rows
  \end{tabularx}\par
  \endgroup
}
\newcommand{\cvpersonalrow}[2]{%
  \cc@rows=\expandafter{\the\cc@rows #1 & #2 \\}\cc@hadrowstrue}
\newcommand{\cvcontact}[2]{%
  \ifcc@hadcontact\else
    \ifcc@hadrows\cc@rows=\expandafter{\the\cc@rows \\}\fi
    \cc@hadcontacttrue
  \fi
  \cc@rows=\expandafter{\the\cc@rows \cc@icon{#1} & #2 \\}}

% --- Levels (skills and languages) -------------------------------------------------
\newlength{\cc@barwidth}
\setlength{\cc@barwidth}{2.1cm}
\newcount\cc@i

% \cc@dots{<filled>}{<total>}
\newcommand{\cc@dots}[2]{%
  \cc@i=0
  \loop\ifnum\cc@i<#2\relax
    \advance\cc@i by 1
    \hspace{0.5em}{\tiny\ifnum\cc@i>#1\relax\color{black!20}\else\color{cartella-accent}\fi\faCircle}\hspace{0.5em}%
  \repeat
}
% \cc@bar{<filled>}{<total>}
\newcommand{\cc@bar}[2]{%
  \makebox[\cc@barwidth][l]{%
    \rlap{\color{black!12}\rule[0.32ex]{\cc@barwidth}{0.7ex}}%
    {\color{cartella-accent}\rule[0.32ex]{\dimexpr\cc@barwidth*#1/#2\relax}{0.7ex}}}%
}
\newcommand{\cc@level}[2]{%
  \cc@ifempty{#1}{}{\ifnum#1>0 \csname cc@\cc@levelstyle\endcsname{#1}{#2}\fi}}

\newenvironment{cvlevels}[1]{%
  \edef\cc@levelstyle{\cc@stylename{#1}}%
  \par\noindent\begin{tabular}{@{}>{\bfseries\footnotesize}l @{\hspace{0.8em}} l@{}}%
}{%
  \end{tabular}\par
}
\newcommand{\cc@stylename}[1]{\ifnum\pdfstrcmp{#1}{bars}=0 bar\else dots\fi}
\newcommand{\cvlevel}[3]{#1 & \cc@level{#2}{#3} \\}

\newenvironment{cvlanguages}[1]{%
  \edef\cc@levelstyle{\cc@stylename{#1}}%
  \par\begingroup
  \setlength{\tabcolsep}{3pt}%
  \tabularx{\linewidth}{@{}l | l >{\raggedright\arraybackslash}X@{}}%
}{%
  \endtabularx
  \endgroup\par
}
% \cvlanguage{<name>}{<CEFR>}{<level>}{<max>}{<native: 0/1>}{<note>}
\newcommand{\cvlanguage}[6]{%
  \textbf{#1} & #2 &
  \ifnum0#5=1 \cvlabel{native}\else\cc@level{#3}{#4}\fi
  \cc@ifempty{#6}{}{\ #6} \\}

% --- Other entry styles ------------------------------------------------------------
\newenvironment{cvtags}{\par\begingroup\raggedright}{\par\endgroup}
\newcommand{\cvtag}[1]{%
  \tikz[baseline]\node[anchor=base, draw=black, line width=0.4pt, rounded corners=3pt,
    inner xsep=0.9ex, inner ysep=0.7ex, text height=1.5ex, text depth=0.25ex]{#1};%
  \vspace{0.25ex} }

\newif\ifcc@firstinline
\newenvironment{cvinline}{%
  \par\begingroup\footnotesize\sloppy\raggedright\setlength{\parskip}{0pt}\cc@firstinlinetrue
}{%
  \par\endgroup
}
\newcommand{\cvinlineitem}[1]{%
  \ifcc@firstinline\cc@firstinlinefalse\else\ \textperiodcentered\ \fi#1}

\newenvironment{cvbullets}{%
  \begin{itemize}[nosep, topsep=0pt, partopsep=0pt, leftmargin=*]%
}{%
  \end{itemize}%
}

\endinput
