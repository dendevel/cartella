% -----------------------------------------------------------------------------
% example-starter-letter.cls -- "Example: Starter" cover letter
%
% Part of Cartella. Copyright (C) 2026 dendevel.
% SPDX-License-Identifier: AGPL-3.0-or-later
%
% Implements the cover-letter part of the Cartella layout interface, API
% version 1 (docs/LAYOUTS.md, section 4): the CV's header, sender on the
% right, recipient on the left, then place and date, subject and the text.
% -----------------------------------------------------------------------------
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{example-starter-letter}[2026/11/23 Example starter layout: cover letter]

\def\es@language{ngerman}
\DeclareOption{ngerman}{\def\es@language{ngerman}}
\DeclareOption{english}{\def\es@language{english}}
\DeclareOption*{\ClassWarning{example-starter-letter}{Unknown option `\CurrentOption'}}
\ProcessOptions\relax

\LoadClass[a4paper,11pt]{article}
\RequirePackage{example-starter}
\RequirePackage[a4paper, left=2.5cm, right=2.5cm, top=1.8cm, bottom=2.5cm]{geometry}
\pagestyle{empty}

% --- Letter data -------------------------------------------------------------------
\def\es@sender{}
\def\es@recipient{}
\def\es@place{}
\def\es@subject{}
\def\es@contacts{}
% Address lines arrive already joined with \\.
\newcommand{\lettersender}[1]{\def\es@sender{#1}}
% Called zero or more times; collect the rows.
\newcommand{\lettercontact}[2]{\g@addto@macro\es@contacts{\\ \es@contactlabel{#1}: #2}}
\newcommand{\letterrecipient}[1]{\def\es@recipient{#1}}
\newcommand{\letterplace}[1]{\def\es@place{#1}}
\newcommand{\lettersubject}[1]{\def\es@subject{#1}}

% --- Letter ------------------------------------------------------------------------
% The argument is the salutation; the paragraphs follow inside the environment.
\newenvironment{cvletter}[1]{%
  \es@header
  % Sender, right-aligned. Built before the tabular: a conditional inside a
  % table cell that contains \\ is fragile.
  \ifx\es@sender\@empty\def\es@senderrows{}\else\def\es@senderrows{\\ \es@sender}\fi
  {\raggedleft\small
    \begin{tabular}{@{}l@{}}
      \textbf{\es@firstname\ \es@lastname}\es@senderrows\es@contacts
    \end{tabular}\par}%
  \vspace{1.2cm}%
  {\raggedright\es@recipient\par}%
  \vspace{1cm}%
  {\raggedleft\ifx\es@place\@empty\else\es@place, \fi\today\par}%
  \vspace{1em}%
  \ifx\es@subject\@empty\else{\bfseries\es@subject\par}\vspace{1em}\fi
  \setlength{\parskip}{0.6em}%
  #1\par
}{%
  \par
}

\newcommand{\letterclosing}[2]{%
  \par\vspace{1em}%
  #1\par
  \vspace{2.5em}%
  #2\par
}
\newcommand{\letterenclosures}[1]{\par\vspace{1em}{\small #1\par}}
\newcommand{\letterps}[1]{\par\vspace{0.5em}{\small P.S. #1\par}}

\endinput
